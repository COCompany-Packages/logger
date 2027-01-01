> **Idioma:** [English](./hono.md) | **Español** · [README del paquete](../../README.es.md)

# Adaptador para Hono

```ts
import {
    createHonoLoggerMiddleware,
    type HonoContextLike,
    type HonoLoggerMiddlewareOptions,
    type HonoNext,
} from "@co-company/logger/hono";
```

> **Alias de subruta:** También se exporta de forma idéntica desde `@co-company/logger/adapters/hono`.

## Descripción general

El adaptador para Hono proporciona una fábrica de middleware asíncrono (`createHonoLoggerMiddleware`) que vincula el contexto de correlación por solicitud mediante `AsyncLocalStorage`, mide la latencia de la solicitud usando TC39 `Temporal`, sanitiza las URL y las cabeceras de correlación para evitar fugas de secretos e inyección de logs, y emite registros estructurados de acceso HTTP y de errores no controlados.

Utiliza tipado estructural (`HonoContextLike`, `HonoNext`), por lo que tiene **cero dependencias en tiempo de ejecución sobre `hono`**. En `package.json`, `hono` (`>=4.0.0 <5.0.0`) se declara como dependencia *peer* opcional.

> **Nota de entorno:** Este adaptador importa `randomUUID` desde `"node:crypto"`, utiliza `LogContextStore` respaldado por `"node:async_hooks"` (`AsyncLocalStorage`) y depende de TC39 `Temporal`. Úsalo en Node.js `>=26` (o en un entorno con compatibilidad Node equivalente y soporte para `Temporal`).

### Cuándo usarlo

- Ejecutas un servidor Hono v4 en Node.js `>=26` y necesitas propagación automática de `correlationId` a través de manejadores `async`/`await`, servicios y *child loggers*.
- Quieres logs estructurados de solicitudes HTTP cuyo nivel se mapee automáticamente a partir de `c.res.status` (`info` para `< 400`, `warn` para `>= 400`, `error` para `>= 500`).
- Quieres que los parámetros de consulta sensibles y las credenciales en URL se redacten automáticamente tanto en el mensaje del log como en `context.path`.
- Quieres registrar errores no controlados con metadatos de la solicitud y latencia basada en `Temporal` antes de relanzarlos al manejador `app.onError(...)` de Hono.

### Ciclo de vida y comportamiento de la solicitud

1. **Extracción de cabecera:** Lee `c.req.header(headerName)` usando `correlationHeader.toLowerCase()` (por defecto `"x-correlation-id"`).
2. **Sanitización y respaldo del ID de correlación:** Pasa el valor sin procesar por la función interna `sanitizeCorrelationId`. Los valores ausentes, vacíos o inválidos se reemplazan por un `randomUUID()` nuevo generado con `node:crypto`.
3. **Eco en cabecera de respuesta:** Establece el ID resuelto en la respuesta mediante `c.header(headerName, correlationId)`.
4. **Temporizador y sanitización de URL:** Captura `startedAt = Temporal.Now.instant()` y sanitiza previamente `c.req.url` mediante la función interna `resolveAdapterRedactor(targetLogger, true)` (llamando a `redactor.sanitizeUrl(c.req.url)`).
5. **Vinculación de contexto:** Ejecuta `await next()` dentro de `store.run({ correlationId }, async () => { ... })` para que toda llamada de log posterior herede `correlationId`.
6. **Registro al finalizar:** Si `skip?.(c)` no devuelve `true`, lee `const statusCode = c.res.status`, calcula `durationMs = elapsedMsSince(startedAt)` (redondeado a 0.01 ms) y registra `${c.req.method} ${safePath}` con nivel `"error"` (`statusCode >= 500`), `"warn"` (`statusCode >= 400`) o `"info"` (`statusCode < 400`).
7. **Registro de errores:** Si `next()` lanza una excepción o rechaza su promesa, calcula `durationMs`, **siempre** registra `Unhandled Hono error in ${c.req.method} ${safePath}` con nivel `"error"` y `{ method, path, durationMs, err }` (ignorando `skip`), y relanza `err`.

---

## Referencia de la API

### Símbolos exportados (`@co-company/logger/hono`)

| Símbolo | Tipo | Resumen |
| :--- | :--- | :--- |
| `HonoContextLike` | `interface` | Subconjunto estructural de un `Context` de Hono requerido por el middleware. |
| `HonoNext` | `type` | Firma de continuación asíncrona `next` de Hono: `() => Promise<void>`. |
| `HonoLoggerMiddlewareOptions` | `interface` | Opciones de configuración para `createHonoLoggerMiddleware`. |
| `createHonoLoggerMiddleware` | `function` | Fábrica que devuelve un middleware asíncrono de Hono `(c, next) => Promise<void>`. |

---

### `HonoContextLike`

Interfaz estructural de contexto Hono (cero dependencias en tiempo de ejecución sobre Hono).

| Miembro | Tipo | Obligatorio | Descripción |
| :--- | :--- | :--- | :--- |
| `req.method` | `string` (readonly) | Sí | Método HTTP de la solicitud (p. ej., `"GET"`, `"PATCH"`, `"POST"`). |
| `req.url` | `string` (readonly) | Sí | URL completa de la solicitud (incluido origen y cadena de consulta). Se sanitiza con `redactor.sanitizeUrl(c.req.url)` tanto para el mensaje como para `context.path`. |
| `req.path` | `string` (readonly) | Sí | Ruta de la solicitud sin cadena de consulta (útil dentro de predicados `skip` personalizados). |
| `req.header(name)` | `(name: string) => string \| undefined` | Sí | Lee el valor de una cabecera de solicitud por nombre (invocada con `correlationHeader` en minúsculas). |
| `res.status` | `number` (readonly) | Sí | Código de estado HTTP de la respuesta leído tras resolverse `await next()`. |
| `header(name, value)` | `(name: string, value: string) => void` | Sí | Establece una cabecera de respuesta (invocada con `correlationHeader` en minúsculas y el `correlationId` resuelto). |

---

### `HonoNext`

```ts
export type HonoNext = () => Promise<void>;
```

Representa la continuación de la cadena de middlewares de Hono.

---

### `HonoLoggerMiddlewareOptions`

| Opción | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger \| undefined` | Proxy global `logger` | Instancia de logger utilizada para emitir logs de acceso y errores y resolver `INTERNAL_REDACTOR`. |
| `contextStore` | `LogContextStore` | `defaultLogContext` | Almacén respaldado por `AsyncLocalStorage` usado para vincular `{ correlationId }` durante la solicitud. |
| `correlationHeader` | `string` | `"x-correlation-id"` | Nombre de cabecera de entrada y salida para el ID de correlación. Se convierte con `.toLowerCase()`. |
| `validateUuid` | `boolean` | `false` | Cuando es `true`, acepta IDs de correlación entrantes solo si cumplen el patrón UUID; los valores inválidos se reemplazan por `randomUUID()`. |
| `skip` | `(c: HonoContextLike) => boolean` | `undefined` | Predicado evaluado **después** de que `await next()` finalice correctamente. Devuelve `true` para omitir el log de acceso. **No** omite los logs de errores no controlados. |

---

### `createHonoLoggerMiddleware(options?)`

```ts
export function createHonoLoggerMiddleware(
    options?: HonoLoggerMiddlewareOptions,
): (c: HonoContextLike, next: HonoNext) => Promise<void>;
```

#### Parámetros

| Parámetro | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `options` | `HonoLoggerMiddlewareOptions` | `{}` | Configuración opcional del middleware. |

#### Valor de retorno

Devuelve un middleware asíncrono `(c: HonoContextLike, next: HonoNext) => Promise<void>`.

#### Cargas útiles emitidas

| Evento | Nivel | Formato del mensaje | Metadatos (`context`) / Error |
| :--- | :--- | :--- | :--- |
| Respuesta `statusCode < 400` | `"info"` | `${c.req.method} ${safePath}` | `{ method, path: safePath, statusCode, durationMs }` |
| Respuesta `400 <= statusCode < 500` | `"warn"` | `${c.req.method} ${safePath}` | `{ method, path: safePath, statusCode, durationMs }` |
| Respuesta `statusCode >= 500` | `"error"` | `${c.req.method} ${safePath}` | `{ method, path: safePath, statusCode, durationMs }` |
| Error lanzado/rechazado en `next()` | `"error"` | `Unhandled Hono error in ${c.req.method} ${safePath}` | `{ method, path: safePath, durationMs }` más `err` serializado en `record.error` |

#### Comportamiento ante errores

`createHonoLoggerMiddleware` **no** silencia errores. Cuando `next()` lanza una excepción o rechaza, registra el error una vez con `method`, `path` sanitizado, `durationMs` y `err`, y relanza el error original sin modificar para que `app.onError(...)` de Hono construya la respuesta HTTP.

---

### Comportamiento interno compartido (`src/adapters/shared.ts`)

> Los ayudantes siguientes son internos de `@co-company/logger` y **no** se exportan desde `@co-company/logger/hono`. Se documentan aquí porque el comportamiento de seguridad de Hono depende directamente de ellos.

| Ayudante interno | Comportamiento |
| :--- | :--- |
| `sanitizeCorrelationId(raw, options?)` | Devuelve `undefined` si `raw` está vacío o solo contiene espacios tras `.trim()`. Si `options?.validateUuid` es `true`, valida contra `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`. De lo contrario, valida contra `/^[A-Za-z0-9._:/-]{1,128}$/` (rechaza CR/LF, espacios, caracteres de control y valores mayores a 128 caracteres). |
| `resolveAdapterRedactor(targetLogger, sanitizeQuery = true)` | Lee `targetLogger[Symbol.for("@co-company/logger/internal-redactor")]`. Si no existe (p. ej., un wrapper `Logger` personalizado), usa `createRedactor({ redactUrls: true })`. Hono siempre pasa `sanitizeQuery = true`, por lo que las credenciales en URL y los parámetros de consulta sensibles (`token`, `access_token`, `api_key`, `password`, `secret`, `stream_key`, etc.) se reemplazan por la cadena de reemplazo del redactor (`"[REDACTED]"` por defecto). |

---

## Ejemplos

### 1. Inicio rápido con Hono

```ts
import { Hono } from "hono";
import { configureLogger } from "@co-company/logger";
import { createHonoLoggerMiddleware } from "@co-company/logger/hono";

configureLogger({
    service: "edge-api",
    environment: "production",
    level: "info",
    format: "json",
});

const app = new Hono();

app.use("*", createHonoLoggerMiddleware());

app.get("/status", (c) => {
    return c.json({ ok: true, timestamp: Temporal.Now.instant().toString() });
});

export default app;
```

### 2. Opciones personalizadas: validación estricta de UUID, omisión de health checks y child logger

```ts
import { Hono } from "hono";
import { createLogger, LogContextStore } from "@co-company/logger";
import { createHonoLoggerMiddleware } from "@co-company/logger/hono";

const requestContext = new LogContextStore();
const baseLogger = createLogger({
    service: "users-hono",
    level: "info",
    format: "json",
    contextStore: requestContext,
});
const httpLogger = baseLogger.child({ module: "http" });

const app = new Hono();

app.use(
    "*",
    createHonoLoggerMiddleware({
        logger: httpLogger,
        contextStore: requestContext,
        correlationHeader: "X-Trace-Correlation", // se normaliza a minúsculas internamente
        validateUuid: true,
        skip: (c) => c.req.path === "/healthz" || c.req.path.startsWith("/static/"),
    }),
);

app.get("/healthz", (c) => c.text("ok"));

app.post("/v1/users", (c) => {
    requestContext.set({ tenantId: "tenant-west" });
    baseLogger.child({ module: "users" }).info("Usuario creado", {
        createdOn: Temporal.Now.plainDateISO().toString(),
    });
    return c.json({ created: true }, 201);
});
```

### 3. Manejo de errores con `app.onError` de Hono

Dado que `createHonoLoggerMiddleware` registra y relanza errores no controlados (incluso cuando `skip` coincide con la ruta), `app.onError` de Hono se encarga únicamente de construir la respuesta HTTP de error.

```ts
import { Hono } from "hono";
import { logger } from "@co-company/logger";
import { createHonoLoggerMiddleware } from "@co-company/logger/hono";

const app = new Hono();

app.use(
    "*",
    createHonoLoggerMiddleware({
        logger: logger.child({ module: "gateway" }),
        skip: (c) => c.req.path === "/health",
    }),
);

app.onError((err, c) => {
    return c.json(
        {
            error: "Internal Server Error",
            detail: err.message,
            at: Temporal.Now.instant().toString(),
        },
        500,
    );
});

app.get("/boom", () => {
    throw new Error("Upstream RPC failed");
});
```

### 4. Pruebas unitarias sin Hono en tiempo de ejecución (mock estructural + `MemoryTransport`)

```ts
import assert from "node:assert/strict";
import { createLogger, LogContextStore, MemoryTransport } from "@co-company/logger";
import { createHonoLoggerMiddleware, type HonoContextLike } from "@co-company/logger/hono";

const store = new LogContextStore();
const memory = new MemoryTransport();
const testLogger = createLogger({
    level: "info",
    format: "json",
    contextStore: store,
    transports: [memory],
});

const middleware = createHonoLoggerMiddleware({ logger: testLogger, contextStore: store });
const responseHeaders: Record<string, string> = {};

const c: HonoContextLike = {
    req: {
        method: "PATCH",
        url: "https://edge.co/v1/users?token=secret123&role=editor",
        path: "/v1/users",
        header: (name) => (name === "x-correlation-id" ? "hono-req-42" : undefined),
    },
    res: { status: 200 },
    header: (name, value) => {
        responseHeaders[name] = value;
    },
};

await middleware(c, async () => {
    assert.equal(store.get()?.correlationId, "hono-req-42");
});

assert.equal(responseHeaders["x-correlation-id"], "hono-req-42");
assert.equal(memory.records.length, 1);
assert.equal(memory.records[0]?.correlationId, "hono-req-42");
assert.ok(memory.records[0]?.message.includes("token=[REDACTED]"));
assert.ok(!memory.records[0]?.message.includes("secret123"));
```
