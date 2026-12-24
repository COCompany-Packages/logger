# `src/adapters/` — Adaptadores de frameworks y compatibilidad

Esta carpeta contiene adaptadores estructurales (*zero runtime dependencies*) para integrar `@co-company/logger` con los frameworks más usados en Node.js y Angular, además de envoltorios de compatibilidad progresiva para migraciones desde loggers legados:

- **`index.ts`**: archivo *barrel* con los adaptadores de servidor (`express`, `nestjs`, `fastify`, `koa`, `hono`, `compat`).
- **`angular.ts`**: integración DI para Angular >= 22 (< 24) sobre `@co-company/logger/browser` (cero imports `node:*`).
- **`compat.ts`**: adaptadores de compatibilidad para migración gradual (`LegacyMediaLogger` y `PinoCompatLogger`).
- **`express.ts`**: middlewares de contexto (`AsyncLocalStorage`), logging HTTP y logging de errores para Express.
- **`fastify.ts`**: registro de hooks de ciclo de vida (`onRequest`, `onResponse`, `onError`) para Fastify.
- **`hono.ts`**: middleware de contexto, latencia `Temporal` y captura de errores para Hono.
- **`koa.ts`**: middleware de contexto, latencia `Temporal` y captura de errores para Koa.
- **`nestjs.ts`**: `NestLoggerAdapter` (`LoggerService`), middleware funcional HTTP y helper `logNestException` para `ExceptionFilter`.

> Todos los adaptadores usan interfaces estructurales (`*Like`) para no imponer dependencias de tiempo de ejecución sobre ningún framework.

---

## 1. `index.ts` — Re-exportaciones de adaptadores Node.js

Re-exporta todas las funciones, clases, constantes y tipos de:
- `./express.js`
- `./nestjs.js`
- `./fastify.js`
- `./koa.js`
- `./hono.js`
- `./compat.js`

*(El adaptador de Angular se importa mediante `@co-company/logger/angular` o `@co-company/logger/adapters/angular` para garantizar bundles de navegador sin módulos `node:*`.)*

---

## 2. `angular.ts` — Adaptador para Angular >= 22 (< 24)

### Constantes e interfaces exportadas

#### `CO_LOGGER_TOKEN`
Símbolo global `Symbol.for("@co-company/logger/angular")` utilizado como token de inyección de dependencias en Angular (`inject(CO_LOGGER_TOKEN)`).

#### `AngularValueProvider<T>`
Forma estructural del `ValueProvider` de Angular para registrar el logger sin acoplar `@angular/core` en el bundle de la librería.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `provide` | `symbol` | `CO_LOGGER_TOKEN` | Token DI bajo el cual Angular registra el valor. |
| `useValue` | `T` | Instancia `Logger` creada | Valor inyectado por el contenedor DI. |

#### `AngularLoggerOptions`
Extiende `BrowserLoggerConfig` (ver todas sus propiedades en `src/browser/README.md`) añadiendo:

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `instance` | `Logger \| undefined` | `undefined` | Reutiliza una instancia `Logger` ya creada en lugar de construir una nueva. |
| `service` | `string \| undefined` | `"angular-app"` | Nombre de servicio asignado por defecto en `createAngularLogger`. |
| *(resto de `BrowserLoggerConfig`)* | `BrowserLoggerConfig` | Igual que `createBrowserLogger` | `level`, `format`, `jsonPreset`, `project`, `module`, `version`, `environment`, `defaultContext`, `colors`, `timestamp`, `transports`, `redaction`, `serialization`, `contextStore`, `clock`, `onTransportError`, `sink`, `passStructuredMeta`. |

### `createAngularLogger(options?)`

Crea un logger seguro para navegador configurado para aplicaciones Angular (con `service: "angular-app"` por defecto), o devuelve `options.instance` si se proporciona.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `options` | `AngularLoggerOptions` | `{}` | Configuración del logger o instancia preconstruida. |

**Retorno:** `Logger`.

### `provideCoLogger(options?)`

Devuelve una tupla inmutable de un `AngularValueProvider<Logger>` lista para pasar a `bootstrapApplication(AppComponent, { providers: [...provideCoLogger(...)] })`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `options` | `AngularLoggerOptions` | `{}` | Opciones delegadas a `createAngularLogger`. |

**Retorno:** `readonly [AngularValueProvider<Logger>]`.

*(Además re-exporta de `../browser/index.js`: `BrowserConsoleTransport`, `CallbackTransport`, `MemoryTransport`, `createBrowserLogger`, `configureDefaultBrowserLogger`, `getDefaultBrowserLogger`, `silenceDefaultBrowserLogger`, `BrowserLoggerConfig`, `Logger`.)*

```ts
import {
    CO_LOGGER_TOKEN,
    createAngularLogger,
    provideCoLogger,
    type AngularLoggerOptions,
} from "@co-company/logger/angular";

const angularOptions: AngularLoggerOptions = {
    service: "admin-portal", // Sobrescribe el valor por defecto "angular-app"
    environment: "production", // Activa nivel info y stack solo en errores
    level: "warn", // Muestra solo warn, error y fatal en consola del navegador
    timestamp: "time", // Formato HH:mm:ss.SSS con Temporal
    passStructuredMeta: true, // Permite inspeccionar metadatos en DevTools
    redaction: { enabled: true, redactPiiEmails: true }, // Oculta secretos y correos
};

// Opción A: registrar directamente en providers de Angular
const providers = provideCoLogger(angularOptions);

// Opción B: crear la instancia primero y compartirla con provideCoLogger({ instance })
const sharedLogger = createAngularLogger(angularOptions);
const sharedProviders = provideCoLogger({ instance: sharedLogger });

console.log(CO_LOGGER_TOKEN, providers.length, sharedProviders.length);
```

---

## 3. `compat.ts` — Adaptadores de compatibilidad para migraciones

### `LegacyMediaLogger` y `createLegacyMediaLogger(logger)`

Envuelve un `Logger` para exponer exactamente la firma histórica del Media Server (`debug`, `info`, `warn`, `error` con `(message: string, context?: Record<string, unknown>) => void`).

#### Métodos de `LegacyMediaLogger`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `debug` | `(message: string, context?: Record<string, unknown>) => void` | — | Delega a `logger.debug(message, context)`. |
| `info` | `(message: string, context?: Record<string, unknown>) => void` | — | Delega a `logger.info(message, context)`. |
| `warn` | `(message: string, context?: Record<string, unknown>) => void` | — | Delega a `logger.warn(message, context)`. |
| `error` | `(message: string, context?: Record<string, unknown>) => void` | — | Delega a `logger.error(message, context)`. |

#### Parámetros de `createLegacyMediaLogger(logger)`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger` | *(requerido)* | Instancia `@co-company/logger` subyacente. |

**Retorno:** `LegacyMediaLogger`.

### `PinoCompatLogger` y `createPinoCompatLogger(logger)`

Envuelve un `Logger` para admitir las convenciones clásicas de Pino (`logger.info("msg")`, `logger.info({ a: 1 }, "msg")`, `logger.error({ err }, "msg")` y `logger.child({ module })`), manteniendo intacta la propagación de `AsyncLocalStorage` y redacción de `@co-company/logger`.

#### Métodos de `PinoCompatLogger`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `trace` / `debug` / `info` / `warn` / `error` / `fatal` | `(objOrMsg: LogMeta \| string, msg?: string) => void` | `msg = ""` cuando `objOrMsg` es objeto | Traduce la llamada estilo Pino al método equivalente del `Logger`. |
| `child` | `(bindings: LogMeta) => PinoCompatLogger` | — | Crea un logger hijo envuelto nuevamente en `PinoCompatLogger`. |

#### Parámetros de `createPinoCompatLogger(logger)`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger` | *(requerido)* | Instancia `@co-company/logger` subyacente. |

**Retorno:** `PinoCompatLogger`.

```ts
import { createLogger } from "@co-company/logger";
import {
    createLegacyMediaLogger,
    createPinoCompatLogger,
} from "@co-company/logger/adapters/compat";

const baseLogger = createLogger({ service: "media-hub", level: "debug" });

// Adaptador para módulos antiguos del Media Server
const mediaLog = createLegacyMediaLogger(baseLogger.child({ module: "rtmp-ingest" }));
mediaLog.info("Transmisión recibida", { streamId: "live-01", bitrateKbps: 4500 });

// Adaptador compatible con llamadas estilo Pino
const pinoLog = createPinoCompatLogger(baseLogger).child({ module: "transcoder" });
pinoLog.info({ resolution: "1080p", fps: 60 }, "Perfil de transcodificación activo");
pinoLog.error({ err: new Error("Codec no soportado") }, "Error al iniciar pipeline");
```

---

## 4. `express.ts` — Middlewares para Express

### Tipos estructurales exportados

| Nombre | Tipo / Propiedades | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `ExpressRequestLike` | `{ method: string; path?: string; originalUrl?: string; url?: string; ip?: string; headers: Record<string, string \| string[] \| undefined> }` | — | Forma estructural mínima de `express.Request`. |
| `ExpressResponseLike` | `{ statusCode: number; setHeader?(name, value): unknown; on?(event: "finish" \| "close", listener: () => void): unknown }` | — | Forma estructural mínima de `express.Response`. |
| `ExpressNextFunction` | `(err?: unknown) => void` | — | Función `next` de Express. |
| `ExpressMiddleware` | `(req: ExpressRequestLike, res: ExpressResponseLike, next: ExpressNextFunction) => void` | — | Firma de middleware estándar de Express. |
| `ExpressErrorMiddleware` | `(err: unknown, req: ExpressRequestLike, res: ExpressResponseLike, next: ExpressNextFunction) => void` | — | Firma de middleware de manejo de errores (4 parámetros). |

### `createExpressContextMiddleware(options?)`

Lee (o genera) el `correlationId` de la cabecera HTTP configurada, lo refleja en la respuesta con `res.setHeader(...)` y ejecuta `next()` dentro de `store.run(context, ...)` para propagarlo por toda la petición.

#### `ExpressContextMiddlewareOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `contextStore` | `LogContextStore \| undefined` | `defaultLogContext` | Almacén `AsyncLocalStorage` donde se guarda el contexto de la petición. |
| `correlationHeader` | `string \| undefined` | `"x-correlation-id"` | Nombre de cabecera HTTP (normalizado a minúsculas) para leer y devolver el `correlationId`. |
| `validateUuid` | `boolean \| undefined` | `true` | Si es `true`, valida que el valor entrante cumpla formato UUID; si no es válido, genera uno nuevo. |
| `generateId` | `(() => string) \| undefined` | `() => randomUUID()` | Generador de nuevos `correlationId`. |
| `extractContext` | `((req: ExpressRequestLike) => LogContext) \| undefined` | `undefined` | Extrae metadatos adicionales de `req` (ej. `tenantId`, `traceId`) que se fusionan con `correlationId`. |

**Retorno:** `ExpressMiddleware`.

### `createExpressHttpLoggerMiddleware(options)`

Captura `Temporal.Now.instant()` al entrar la petición y, al dispararse `res.on("finish")`, emite un log estructurado con `method`, `path` (URL sanitizada), `statusCode`, `durationMs` y opcionalmente `ip` y `userAgent`. Nivel por defecto: `>= 500` → `"error"`, `>= 400` → `"warn"`, resto → `"info"`.

#### `ExpressHttpLoggerOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger` | *(requerido)* | Logger utilizado para emitir los registros HTTP. |
| `skip` | `((req: ExpressRequestLike, res: ExpressResponseLike) => boolean) \| undefined` | `undefined` | Permite omitir rutas ruidosas (ej. `/health`, `/metrics`). |
| `customLogLevel` | `((req: ExpressRequestLike, res: ExpressResponseLike) => LogLevel) \| undefined` | `5xx -> error`, `4xx -> warn`, resto `info` | Selecciona manualmente el nivel de log según petición y respuesta. |
| `includeIp` | `boolean \| undefined` | `false` | Adjunta `req.ip` en el payload si está presente. |
| `includeUserAgent` | `boolean \| undefined` | `false` | Adjunta la cabecera `user-agent` como `userAgent`. |
| `sanitizeQuery` | `boolean \| undefined` | `true` | Redacta credenciales y parámetros sensibles en `path` antes de loguear. |

**Retorno:** `ExpressMiddleware`.

### `createExpressErrorLoggerMiddleware(options)`

Middleware de 4 argumentos que registra errores con `method` y `path` sanitizado y delega siempre el error al siguiente manejador (`next(err)`). Si `isOperationalError(err)` retorna `true`, emite `logger.warn`; de lo contrario emite `logger.error`.

#### `ExpressErrorLoggerOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger` | *(requerido)* | Logger utilizado para registrar los errores HTTP. |
| `isOperationalError` | `((err: unknown) => boolean) \| undefined` | `() => false` | Clasifica errores esperados/operacionales (`warn`) frente a fallos inesperados (`error`). |

**Retorno:** `ExpressErrorMiddleware`.

```ts
import express from "express";
import { createLogger } from "@co-company/logger";
import {
    createExpressContextMiddleware,
    createExpressHttpLoggerMiddleware,
    createExpressErrorLoggerMiddleware,
} from "@co-company/logger/express";

const app = express();
const logger = createLogger({ service: "orders-express", format: "json" });

// 1. Vincular correlationId y metadatos por petición en AsyncLocalStorage
app.use(
    createExpressContextMiddleware({
        correlationHeader: "x-correlation-id", // Cabecera de entrada y salida
        validateUuid: true, // Rechaza IDs malformados y genera UUID nuevo
        extractContext: (req) => ({
            tenantId: typeof req.headers["x-tenant-id"] === "string" ? req.headers["x-tenant-id"] : undefined,
        }),
    }),
);

// 2. Registrar cada respuesta HTTP con latencia medida con Temporal
app.use(
    createExpressHttpLoggerMiddleware({
        logger, // Logger de la aplicación
        skip: (req) => req.path === "/health", // Omite healthchecks
        includeIp: true, // Incluye IP del cliente
        includeUserAgent: true, // Incluye User-Agent
        sanitizeQuery: true, // Redacta ?token=... y ?api_key=...
    }),
);

app.get("/orders", (_req, res) => {
    logger.info("Consultando órdenes"); // Hereda correlationId y tenantId automáticamente
    res.json({ ok: true });
});

// 3. Registrar errores no manejados antes del error handler final
app.use(
    createExpressErrorLoggerMiddleware({
        logger,
        isOperationalError: (err) => typeof err === "object" && err !== null && "isOperational" in err,
    }),
);
```

---

## 5. `fastify.ts` — Hooks de ciclo de vida para Fastify

### Tipos estructurales exportados

| Nombre | Tipo / Propiedades | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `FastifyRequestLike` | `{ id?: string; method: string; url: string; ip?: string; headers: Record<string, string \| string[] \| undefined> }` | — | Forma estructural mínima de `FastifyRequest`. |
| `FastifyReplyLike` | `{ statusCode: number; header(name: string, value: string): unknown }` | — | Forma estructural mínima de `FastifyReply`. |
| `FastifyInstanceLike` | `{ addHook(name: "onRequest" \| "onResponse" \| "onError", hook): unknown }` | — | Forma estructural mínima de `FastifyInstance`. |

### `FastifyLoggerPluginOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger` | *(requerido)* | Logger utilizado para registrar respuestas y errores. |
| `contextStore` | `LogContextStore \| undefined` | `defaultLogContext` | Almacén `AsyncLocalStorage` donde se vincula `correlationId`. |
| `correlationHeader` | `string \| undefined` | `"x-correlation-id"` | Cabecera HTTP usada para leer y devolver el `correlationId` (fallback: `request.id` o `randomUUID()`). |
| `skip` | `((request: FastifyRequestLike) => boolean) \| undefined` | `undefined` | Permite omitir el log de `onResponse` para ciertas rutas. |

### `registerFastifyLoggerHooks(fastify, options)`

Registra tres hooks en la instancia de Fastify:
- **`onRequest`**: resuelve `correlationId`, establece la cabecera en `reply`, guarda `Temporal.Now.instant()` en un `WeakMap` y ejecuta `done()` dentro de `store.run({ correlationId }, ...)`.
- **`onResponse`**: mide `elapsedMsSince`, sanitiza `request.url` y loguea con `error` (`>= 500`), `warn` (`>= 400`) o `info`.
- **`onError`**: loguea errores no controlados con `logger.error` y URL sanitizada.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `fastify` | `FastifyInstanceLike` | *(requerido)* | Instancia de Fastify sobre la que se registran los hooks. |
| `options` | `FastifyLoggerPluginOptions` | *(requerido)* | Configuración del plugin de logging. |

**Retorno:** `void`.

```ts
import Fastify from "fastify";
import { createLogger } from "@co-company/logger";
import { registerFastifyLoggerHooks, type FastifyLoggerPluginOptions } from "@co-company/logger/fastify";

const app = Fastify();
const logger = createLogger({ service: "catalog-fastify", format: "json" });

const options: FastifyLoggerPluginOptions = {
    logger, // Logger compartido
    correlationHeader: "x-request-id", // Cabecera personalizada de correlación
    skip: (request) => request.url.startsWith("/health"), // No registra healthchecks
};

registerFastifyLoggerHooks(app, options);

app.get("/items", async () => {
    logger.info("Listando catálogo"); // Incluye correlationId automáticamente
    return { items: [] };
});
```

---

## 6. `hono.ts` — Middleware para Hono

### Tipos estructurales exportados

| Nombre | Tipo / Propiedades | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `HonoContextLike` | `{ req: { method: string; url: string; path: string; header(name: string): string \| undefined }; res: { status: number }; header(name: string, value: string): void }` | — | Forma estructural mínima del `Context` de Hono. |
| `HonoNext` | `() => Promise<void>` | — | Función `next` asíncrona de Hono. |

### `HonoLoggerMiddlewareOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger` | *(requerido)* | Logger utilizado para registrar peticiones y excepciones. |
| `contextStore` | `LogContextStore \| undefined` | `defaultLogContext` | Almacén `AsyncLocalStorage` para el `correlationId`. |
| `correlationHeader` | `string \| undefined` | `"x-correlation-id"` | Cabecera HTTP leída con `c.req.header(...)` y respondida con `c.header(...)`. |
| `skip` | `((c: HonoContextLike) => boolean) \| undefined` | `undefined` | Omite el log de respuesta si devuelve `true`. |

### `createHonoLoggerMiddleware(options)`

Crea un middleware `async (c, next)` que establece el `correlationId`, ejecuta `await next()` dentro de `store.run({ correlationId }, ...)`, mide latencia con `Temporal`, sanitiza `c.req.url` y registra tanto respuestas completadas como excepciones relanzándolas (`throw err`).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `options` | `HonoLoggerMiddlewareOptions` | *(requerido)* | Configuración del middleware de Hono. |

**Retorno:** `(c: HonoContextLike, next: HonoNext) => Promise<void>`.

```ts
import { Hono } from "hono";
import { createLogger } from "@co-company/logger";
import { createHonoLoggerMiddleware, type HonoLoggerMiddlewareOptions } from "@co-company/logger/hono";

const app = new Hono();
const logger = createLogger({ service: "edge-hono", format: "json" });

const options: HonoLoggerMiddlewareOptions = {
    logger, // Logger estructurado
    correlationHeader: "x-correlation-id", // Cabecera propagada en respuesta y contexto
    skip: (c) => c.req.path === "/ping", // Omite endpoint de liveness
};

app.use("*", createHonoLoggerMiddleware(options));

app.get("/users", (c) => {
    logger.info("Consultando usuarios en Hono");
    return c.json({ users: [] });
});
```

---

## 7. `koa.ts` — Middleware para Koa

### Tipos estructurales exportados

| Nombre | Tipo / Propiedades | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `KoaContextLike` | `{ method: string; url: string; path?: string; status: number; headers: Record<string, string \| string[] \| undefined>; set(field: string, value: string): void }` | — | Forma estructural mínima del `Context` de Koa. |
| `KoaNext` | `() => Promise<unknown>` | — | Función `next` asíncrona de Koa. |

### `KoaLoggerMiddlewareOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger` | *(requerido)* | Logger utilizado para registrar respuestas y errores no controlados. |
| `contextStore` | `LogContextStore \| undefined` | `defaultLogContext` | Almacén `AsyncLocalStorage` donde se vincula `correlationId`. |
| `correlationHeader` | `string \| undefined` | `"x-correlation-id"` | Cabecera HTTP leída de `ctx.headers` y asignada mediante `ctx.set(...)`. |
| `skip` | `((ctx: KoaContextLike) => boolean) \| undefined` | `undefined` | Omite el log de respuesta si devuelve `true`. |

### `createKoaLoggerMiddleware(options)`

Crea un middleware `async (ctx, next)` que gestiona el `correlationId`, propaga el contexto por `AsyncLocalStorage`, mide latencia con `Temporal`, sanitiza `ctx.url` y registra respuestas (`5xx` error, `4xx` warn, resto info) y excepciones (relanzando el error original).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `options` | `KoaLoggerMiddlewareOptions` | *(requerido)* | Configuración del middleware de Koa. |

**Retorno:** `(ctx: KoaContextLike, next: KoaNext) => Promise<void>`.

```ts
import Koa from "koa";
import { createLogger } from "@co-company/logger";
import { createKoaLoggerMiddleware, type KoaLoggerMiddlewareOptions } from "@co-company/logger/koa";

const app = new Koa();
const logger = createLogger({ service: "legacy-koa", format: "json" });

const options: KoaLoggerMiddlewareOptions = {
    logger, // Logger estructurado
    correlationHeader: "x-correlation-id", // Cabecera de trazabilidad
    skip: (ctx) => ctx.path === "/health", // Omite healthchecks
};

app.use(createKoaLoggerMiddleware(options));

app.use(async (ctx) => {
    logger.info("Atendiendo petición en Koa");
    ctx.body = { status: "ok" };
});
```

---

## 8. `nestjs.ts` — Adaptador `LoggerService`, middleware y filtro de excepciones para NestJS

### Constantes y tipos estructurales exportados

| Nombre | Tipo / Valor | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `NestLogLevel` | `"log" \| "error" \| "warn" \| "debug" \| "verbose" \| "fatal"` | — | Niveles nativos de NestJS (`verbose -> trace`, `log -> info`, etc.). |
| `CO_LOGGER_TOKEN` | `Symbol.for("@co-company/logger")` | — | Token DI para inyectar `@co-company/logger` en módulos y servicios NestJS. |
| `NestLoggerServiceLike` | `{ log, error, warn, debug?, verbose?, fatal?, setLogLevels? }` | — | Equivalente estructural de `@nestjs/common` `LoggerService`. |
| `NestHttpRequestLike` | `{ method?: string; originalUrl?: string; url?: string; headers?: Record<string, string \| string[] \| undefined> }` | — | Forma estructural de request HTTP en NestJS (Express o Fastify). |
| `NestHttpResponseLike` | `{ statusCode?: number; setHeader?(...): unknown; header?(...): unknown; on?(event: "finish", listener: () => void): unknown }` | — | Forma estructural de response HTTP en NestJS (soporta `setHeader` y `header`). |
| `NestExecutionContextLike` | `{ getClass?(): { name?: string }; getHandler?(): { name?: string }; switchToHttp(): { getRequest(); getResponse() } }` | — | Equivalente estructural de `ArgumentsHost` / `ExecutionContext`. |
| `NestObservableLike<T>` | `{ pipe(...operators: unknown[]): NestObservableLike<T>; subscribe?(observer): unknown }` | — | Equivalente estructural mínimo de `Observable` de RxJS. |
| `NestCallHandlerLike<T>` | `{ handle(): NestObservableLike<T> }` | — | Equivalente estructural de `CallHandler` de NestJS. |

### `NestLoggerAdapter` y `createNestLogger(logger)`

Clase que implementa `NestLoggerServiceLike` para reemplazar el logger integrado de NestJS (`NestFactory.create(AppModule, { logger: createNestLogger(logger) })`).

- Convierte automáticamente el último parámetro `string` de NestJS en un logger hijo (`logger.child({ module: contextName })`).
- En `error()` y `fatal()`, detecta si un parámetro adicional es un `Error`, un `stack` multilínea de NestJS (creando un `Error` sintético preservando la pila), metadatos estructurados o el nombre del contexto.
- `setLogLevels(levels)` actualiza el nivel mínimo del logger al nivel más bajo incluido en `levels` (o `"silent"` si `levels` está vacío).

#### Constructor y fábrica

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger` | *(requerido)* | Instancia `@co-company/logger` envuelta por `NestLoggerAdapter`. |

#### Métodos de `NestLoggerAdapter`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `log` | `(message: unknown, ...optionalParams: unknown[]) => void` | — | Emite con nivel `info`. |
| `warn` | `(message: unknown, ...optionalParams: unknown[]) => void` | — | Emite con nivel `warn`. |
| `debug` | `(message: unknown, ...optionalParams: unknown[]) => void` | — | Emite con nivel `debug`. |
| `verbose` | `(message: unknown, ...optionalParams: unknown[]) => void` | — | Emite con nivel `trace`. |
| `error` | `(message: unknown, ...optionalParams: unknown[]) => void` | — | Emite con nivel `error` extrayendo `Error`, stack trace y contexto. |
| `fatal` | `(message: unknown, ...optionalParams: unknown[]) => void` | — | Emite con nivel `fatal` extrayendo `Error`, stack trace y contexto. |
| `setLogLevels` | `(levels: NestLogLevel[]) => void` | — | Ajusta el nivel mínimo del logger subyacente (vacío → `"silent"`). |

### `createNestLoggerMiddleware(options)`

Crea un middleware funcional compatible con `MiddlewareConsumer.apply(...)` que gestiona `correlationId` (tanto vía `res.setHeader` como `res.header`), ejecuta la cadena dentro de `AsyncLocalStorage` y registra la petición al evento `res.on("finish")` con latencia `Temporal`.

#### `NestMiddlewareOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger` | *(requerido)* | Logger utilizado para registrar las peticiones HTTP completadas. |
| `contextStore` | `LogContextStore \| undefined` | `defaultLogContext` | Almacén `AsyncLocalStorage` donde se almacena el contexto de la petición. |
| `correlationHeader` | `string \| undefined` | `"x-correlation-id"` | Cabecera HTTP para recibir y devolver el `correlationId`. |
| `extractContext` | `((req: NestHttpRequestLike) => LogContext) \| undefined` | `undefined` | Extrae campos contextuales adicionales a partir de la petición. |

**Retorno:** `(req: NestHttpRequestLike, res: NestHttpResponseLike, next: () => void) => void`.

### `logNestException(logger, exception, host)`

Helper pensado para `ExceptionFilter` en NestJS. Obtiene la petición HTTP desde `host.switchToHttp()`, sanitiza la URL, inspecciona `exception.getStatus()` si existe (por defecto `500`), crea un logger hijo con el nombre de la clase controladora (`host.getClass()?.name`) y emite `error` (`>= 500`) o `warn` (`< 500`) incluyendo `method`, `path`, `statusCode`, `handler` y `err`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger` | *(requerido)* | Logger base sobre el que se deriva el módulo controlador. |
| `exception` | `unknown` | *(requerido)* | Excepción capturada por el filtro (`HttpException`, `Error` o valor arbitrario). |
| `host` | `NestExecutionContextLike` | *(requerido)* | Contexto de ejecución / `ArgumentsHost` de NestJS. |

**Retorno:** `void`.

```ts
import { createLogger } from "@co-company/logger";
import {
    CO_LOGGER_TOKEN,
    createNestLogger,
    createNestLoggerMiddleware,
    logNestException,
    type NestExecutionContextLike,
    type NestMiddlewareOptions,
} from "@co-company/logger/nestjs";

const coreLogger = createLogger({ service: "users-nest", format: "json" });

// 1. Adaptador LoggerService para NestFactory.create(AppModule, { logger: nestLogger })
const nestLogger = createNestLogger(coreLogger);
nestLogger.setLogLevels(["log", "warn", "error", "fatal"]); // Nivel efectivo: "info"
nestLogger.log("Módulo de usuarios inicializado", "UsersModule");

// 2. Provider DI para inyectar coreLogger en servicios con @Inject(CO_LOGGER_TOKEN)
const loggerProvider = {
    provide: CO_LOGGER_TOKEN,
    useValue: coreLogger,
};

// 3. Middleware funcional HTTP para MiddlewareConsumer.apply(httpMiddleware).forRoutes("*")
const middlewareOptions: NestMiddlewareOptions = {
    logger: coreLogger, // Logger para peticiones HTTP
    correlationHeader: "x-correlation-id", // Cabecera de correlación
    extractContext: (req) => ({
        tenantId: typeof req.headers?.["x-tenant-id"] === "string" ? req.headers["x-tenant-id"] : undefined,
    }),
};
const httpMiddleware = createNestLoggerMiddleware(middlewareOptions);

// 4. Uso dentro de un ExceptionFilter personalizado
function catchException(exception: unknown, host: NestExecutionContextLike): void {
    logNestException(coreLogger, exception, host);
}

void loggerProvider;
void httpMiddleware;
void catchException;
```
