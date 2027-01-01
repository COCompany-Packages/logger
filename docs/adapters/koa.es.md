> **Idioma:** [English](./koa.md) | **Español** · [README del paquete](../../README.es.md)

# Adaptador para Koa

```ts
import {
    createKoaLoggerMiddleware,
    type KoaContextLike,
    type KoaLoggerMiddlewareOptions,
    type KoaNext,
} from "@co-company/logger/koa";
```

> **Alias de subruta:** También se exporta de forma idéntica desde `@co-company/logger/adapters/koa`.

## Descripción general

El adaptador para Koa proporciona una fábrica de middleware asíncrono (`createKoaLoggerMiddleware`) que vincula el contexto de correlación por solicitud mediante `AsyncLocalStorage`, mide la duración de la solicitud con TC39 `Temporal`, sanitiza las URL y las cabeceras de correlación para evitar fugas de secretos e inyección de logs, y emite registros estructurados de acceso HTTP y de errores no controlados.

Utiliza tipado estructural (`KoaContextLike`, `KoaNext`), por lo que tiene **cero dependencias en tiempo de ejecución sobre `koa`**. En `package.json`, `koa` (`>=2.14.0 <4.0.0`) se declara como dependencia *peer* opcional.

### Cuándo usarlo

- Ejecutas un servidor HTTP Koa v2/v3 en Node.js `>=26` y necesitas propagación automática de `correlationId` hacia servicios, repositorios y *child loggers* a través de límites `async`/`await`.
- Quieres logs estructurados de solicitudes HTTP cuyo nivel se ajuste automáticamente según el código de estado (`info` para `< 400`, `warn` para `>= 400`, `error` para `>= 500`).
- Quieres que los parámetros de consulta sensibles y las credenciales en URL se redacten automáticamente antes de emitir los logs, sin escribir código de logging propio para Koa.
- Quieres registrar errores no controlados con metadatos de la solicitud y duración basada en `Temporal` antes de propagarlos a tu manejador de errores de Koa.

### Ciclo de vida y comportamiento de la solicitud

1. **Extracción de cabecera:** Lee `ctx.headers[headerName]` usando `correlationHeader.toLowerCase()` (por defecto `"x-correlation-id"`). Si la cabecera llega como `string[]`, solo se inspecciona el primer elemento (`raw[0]`).
2. **Sanitización y respaldo del ID de correlación:** Pasa el valor sin procesar por la función interna `sanitizeCorrelationId`. Los valores ausentes, vacíos o inválidos se reemplazan por un `randomUUID()` nuevo generado con `node:crypto`.
3. **Eco en cabecera de respuesta:** Escribe el ID resuelto en la respuesta mediante `ctx.set(headerName, correlationId)`.
4. **Temporizador y sanitización de URL:** Captura `startedAt = Temporal.Now.instant()` y sanitiza previamente `ctx.url` mediante la función interna `resolveAdapterRedactor(targetLogger, true)` (llamando a `redactor.sanitizeUrl(ctx.url)`).
5. **Vinculación de contexto:** Ejecuta `await next()` dentro de `store.run({ correlationId }, async () => { ... })` para que toda llamada de log posterior herede `correlationId`.
6. **Registro al finalizar:** Si `skip?.(ctx)` no devuelve `true`, calcula `durationMs = elapsedMsSince(startedAt)` (redondeado a 0.01 ms) y registra `${ctx.method} ${safePath}` con nivel `"error"` (`status >= 500`), `"warn"` (`status >= 400`) o `"info"` (`status < 400`).
7. **Registro de errores:** Si `next()` lanza una excepción o rechaza su promesa, calcula `durationMs`, **siempre** registra `Unhandled Koa error in ${ctx.method} ${safePath}` con nivel `"error"` y `{ method, path, durationMs, err }` (ignorando `skip`), y relanza `err`.

---

## Referencia de la API

### Símbolos exportados (`@co-company/logger/koa`)

| Símbolo | Tipo | Resumen |
| :--- | :--- | :--- |
| `KoaContextLike` | `interface` | Subconjunto estructural de un `Context` de Koa requerido por el middleware. |
| `KoaNext` | `type` | Firma de continuación asíncrona `next` de Koa: `() => Promise<unknown>`. |
| `KoaLoggerMiddlewareOptions` | `interface` | Opciones de configuración para `createKoaLoggerMiddleware`. |
| `createKoaLoggerMiddleware` | `function` | Fábrica que devuelve un middleware asíncrono de Koa `(ctx, next) => Promise<void>`. |

---

### `KoaContextLike`

Interfaz estructural de contexto Koa (cero dependencias en tiempo de ejecución sobre Koa).

| Miembro | Tipo | Obligatorio | Descripción |
| :--- | :--- | :--- | :--- |
| `method` | `string` (readonly) | Sí | Método HTTP de la solicitud (p. ej., `"GET"`, `"POST"`, `"DELETE"`). |
| `url` | `string` (readonly) | Sí | URL sin procesar de la solicitud, incluida la cadena de consulta. Se sanitiza con `redactor.sanitizeUrl(ctx.url)` antes de registrar. |
| `path` | `string \| undefined` (readonly) | No | Ruta opcional sin cadena de consulta (útil dentro de predicados `skip` personalizados). No se usa para el campo `path` del log: el middleware registra `ctx.url` sanitizado. |
| `status` | `number` (readonly) | Sí | Código de estado HTTP final leído tras resolverse `await next()`. |
| `headers` | `Readonly<Record<string, string \| string[] \| undefined>>` (readonly) | Sí | Mapa de cabeceras de solicitud con claves en minúsculas (compatible con `http.IncomingMessage.headers` de Node.js y Koa). |
| `set(field, value)` | `(field: string, value: string) => void` | Sí | Establece una cabecera de respuesta (invocada con `correlationHeader` en minúsculas y el `correlationId` resuelto). |

---

### `KoaNext`

```ts
export type KoaNext = () => Promise<unknown>;
```

Representa la continuación de la cadena de middlewares de Koa. Cualquier valor de retorno resuelto se ignora; cualquier error lanzado o rechazado se registra y se relanza.

---

### `KoaLoggerMiddlewareOptions`

| Opción | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger \| undefined` | Proxy global `logger` | Instancia de logger utilizada para emitir logs de acceso y errores y resolver `INTERNAL_REDACTOR`. |
| `contextStore` | `LogContextStore` | `defaultLogContext` | Almacén respaldado por `AsyncLocalStorage` usado para vincular `{ correlationId }` durante la solicitud. |
| `correlationHeader` | `string` | `"x-correlation-id"` | Nombre de cabecera de entrada y salida para el ID de correlación. Se convierte con `.toLowerCase()`. |
| `validateUuid` | `boolean` | `false` | Cuando es `true`, acepta IDs de correlación entrantes solo si cumplen el patrón UUID; los valores inválidos se reemplazan por `randomUUID()`. |
| `skip` | `(ctx: KoaContextLike) => boolean` | `undefined` | Predicado evaluado **después** de que `await next()` finalice correctamente. Devuelve `true` para omitir el log de acceso. **No** omite los logs de errores no controlados. |

---

### `createKoaLoggerMiddleware(options?)`

```ts
export function createKoaLoggerMiddleware(
    options?: KoaLoggerMiddlewareOptions,
): (ctx: KoaContextLike, next: KoaNext) => Promise<void>;
```

#### Parámetros

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `options` | `KoaLoggerMiddlewareOptions` | `{}` | Configuración opcional del middleware. |

#### Valor de retorno

Devuelve un middleware asíncrono `(ctx: KoaContextLike, next: KoaNext) => Promise<void>`.

#### Cargas útiles emitidas

| Evento | Nivel | Formato del mensaje | Metadatos (`context`) / Error |
| :--- | :--- | :--- | :--- |
| Respuesta `status < 400` | `"info"` | `${ctx.method} ${safePath}` | `{ method, path: safePath, statusCode: ctx.status, durationMs }` |
| Respuesta `400 <= status < 500` | `"warn"` | `${ctx.method} ${safePath}` | `{ method, path: safePath, statusCode: ctx.status, durationMs }` |
| Respuesta `status >= 500` | `"error"` | `${ctx.method} ${safePath}` | `{ method, path: safePath, statusCode: ctx.status, durationMs }` |
| Error lanzado/rechazado en `next()` | `"error"` | `Unhandled Koa error in ${ctx.method} ${safePath}` | `{ method, path: safePath, durationMs }` más `err` serializado en `record.error` |

#### Comportamiento ante errores

`createKoaLoggerMiddleware` **no** silencia errores. Cuando `next()` lanza una excepción o rechaza, registra el error una vez con `method`, `path` sanitizado, `durationMs` y `err`, y relanza el error original sin modificar para que `app.on("error", ...)` o un middleware externo pueda construir la respuesta HTTP.

---

### Comportamiento interno compartido (`src/adapters/shared.ts`)

> Los ayudantes siguientes son internos de `@co-company/logger` y **no** se exportan desde `@co-company/logger/koa`. Se documentan aquí porque el comportamiento de seguridad de Koa depende directamente de ellos.

| Ayudante interno | Comportamiento |
| :--- | :--- |
| `sanitizeCorrelationId(raw, options?)` | Devuelve `undefined` si `raw` está vacío o solo contiene espacios tras `.trim()`. Si `options?.validateUuid` es `true`, valida contra `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`. De lo contrario, valida contra `/^[A-Za-z0-9._:/-]{1,128}$/` (rechaza CR/LF, espacios, caracteres de control y valores mayores a 128 caracteres). |
| `resolveAdapterRedactor(targetLogger, sanitizeQuery = true)` | Lee `targetLogger[Symbol.for("@co-company/logger/internal-redactor")]`. Si no existe (p. ej., un wrapper `Logger` personalizado), usa `createRedactor({ redactUrls: true })`. Koa siempre pasa `sanitizeQuery = true`, por lo que las credenciales en URL y los parámetros de consulta sensibles (`token`, `access_token`, `api_key`, `password`, `secret`, `stream_key`, etc.) se reemplazan por la cadena de reemplazo del redactor (`"[REDACTED]"` por defecto). |

---

## Ejemplos

### 1. Inicio rápido con Koa

```ts
import Koa from "koa";
import { configureLogger } from "@co-company/logger";
import { createKoaLoggerMiddleware } from "@co-company/logger/koa";

configureLogger({
    service: "orders-api",
    environment: "production",
    level: "info",
    format: "json",
});

const app = new Koa();

// Regístralo al inicio para que cada ruta y middleware herede correlationId
app.use(createKoaLoggerMiddleware());

app.use(async (ctx) => {
    ctx.status = 200;
    ctx.body = { ok: true, serverTime: Temporal.Now.instant().toString() };
});

app.listen(3000);
```

### 2. Opciones personalizadas: validación estricta de UUID, omisión de health checks y almacén dedicado

```ts
import Koa from "koa";
import { createLogger, LogContextStore } from "@co-company/logger";
import { createKoaLoggerMiddleware } from "@co-company/logger/koa";

const requestContext = new LogContextStore();
const httpLogger = createLogger({
    service: "billing-koa",
    level: "info",
    format: "json",
    contextStore: requestContext,
});

const app = new Koa();

app.use(
    createKoaLoggerMiddleware({
        logger: httpLogger,
        contextStore: requestContext,
        correlationHeader: "X-Request-Id", // se normaliza internamente a "x-request-id"
        validateUuid: true, // las cabeceras que no sean UUID se reemplazan por randomUUID()
        skip: (ctx) => ctx.path === "/health" || ctx.path === "/ready",
    }),
);

app.use(async (ctx) => {
    const active = requestContext.get();
    if (ctx.path === "/health") {
        ctx.status = 200;
        ctx.body = { status: "healthy" };
        return;
    }

    requestContext.set({ tenantId: "tenant-acme" });
    httpLogger.info("Factura emitida", {
        billingDate: Temporal.Now.plainDateISO().toString(),
        correlationId: active?.correlationId,
    });
    ctx.status = 201;
    ctx.body = { created: true };
});
```

### 3. Manejo de errores y composición con middleware externo

Coloca un middleware de formato de errores **fuera** de `createKoaLoggerMiddleware` si quieres convertir excepciones en respuestas JSON mientras `createKoaLoggerMiddleware` sigue registrando el error con la ruta sanitizada y la duración transcurrida.

```ts
import Koa from "koa";
import { logger } from "@co-company/logger";
import { createKoaLoggerMiddleware } from "@co-company/logger/koa";

const app = new Koa();

// El middleware externo convierte los errores relanzados en respuestas HTTP JSON
app.use(async (ctx, next) => {
    try {
        await next();
    } catch (err) {
        const status = err instanceof Error && "status" in err ? Number(err.status) : 500;
        ctx.status = status;
        ctx.body = {
            error: status >= 500 ? "Internal Server Error" : (err as Error).message,
            at: Temporal.Now.instant().toString(),
        };
    }
});

// Registra errores no controlados (incluso si skip coincide) y los relanza
app.use(
    createKoaLoggerMiddleware({
        logger: logger.child({ module: "http" }),
        skip: (ctx) => ctx.path === "/metrics",
    }),
);

app.use(async (ctx) => {
    if (ctx.path === "/fail") {
        throw new Error("Payment gateway timeout");
    }
    ctx.status = 204;
});
```

### 4. Pruebas unitarias sin Koa en tiempo de ejecución (mock estructural + `MemoryTransport`)

Dado que `KoaContextLike` es puramente estructural, puedes probar el comportamiento del middleware directamente con `MemoryTransport` sin instalar Koa.

```ts
import assert from "node:assert/strict";
import { createLogger, LogContextStore, MemoryTransport } from "@co-company/logger";
import { createKoaLoggerMiddleware, type KoaContextLike } from "@co-company/logger/koa";

const store = new LogContextStore();
const memory = new MemoryTransport();
const testLogger = createLogger({
    level: "info",
    format: "json",
    contextStore: store,
    transports: [memory],
});

const middleware = createKoaLoggerMiddleware({ logger: testLogger, contextStore: store });
const responseHeaders: Record<string, string> = {};

const ctx: KoaContextLike = {
    method: "GET",
    url: "/api/streams?token=top-secret-token&quality=1080p",
    path: "/api/streams",
    status: 200,
    headers: { "x-correlation-id": "bad\r\nid\nforged" },
    set: (field, value) => {
        responseHeaders[field] = value;
    },
};

await middleware(ctx, async () => {
    const insideStore = store.get();
    assert.ok(insideStore?.correlationId);
});

// La cabecera maliciosa con CRLF fue reemplazada por un UUID seguro
assert.notEqual(responseHeaders["x-correlation-id"], "bad\r\nid\nforged");
assert.equal(memory.records.length, 1);
assert.ok(memory.records[0]?.message.includes("token=[REDACTED]"));
assert.ok(!memory.records[0]?.message.includes("top-secret-token"));
```
