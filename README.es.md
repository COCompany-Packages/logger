# `@co-company/logger`

> **Idioma:** [English](./README.md) | **Español**

Sistema de logging centralizado, sin dependencias de producción, **nativo en Temporal API** y enfocado en seguridad para los servicios Node.js y frameworks web de **C. O. Company**.

- **Requisito de ejecución:** `Node.js >= 26.0.0` (usa la API TC39 `Temporal` nativa — **cero uso de `Date`**).
- **Cero dependencias de producción** en el núcleo.
- **6 niveles de logging:** `trace`, `debug`, `info`, `warn`, `error`, `fatal` (+ `silent`).
- **Redacción automática de secretos:** redacción profunda por clave y patrón RegExp, ocultación de tokens `Bearer`/JWT, limpieza de credenciales en URLs y query strings, y protección contra *log forging* (CRLF/ANSI).
- **Correlación automática de peticiones:** `AsyncLocalStorage` preservado también en sub-loggers `.child()`.
- **Transportes conectables y presets de observabilidad:** `standard`, `gcp` (Cloud Logging) y `otel` (OpenTelemetry).
- **Adaptadores opcionales desacoplados:** Express, NestJS, Fastify, Koa, Hono y wrappers de compatibilidad para Pino y Media Server.

---

## Instalación

```bash
npm install @co-company/logger
```

---

## Inicio rápido

```ts
import { createLogger } from '@co-company/logger';

const logger = createLogger({
  project: 'my-platform',
  service: 'api',
  environment: process.env.NODE_ENV ?? 'development',
  version: '1.0.0',
});

logger.info('Server listening', { port: 3000 });

const authLogger = logger.child({ module: 'auth' });
authLogger.warn('Rate limit reached', { ip: '203.0.113.10', attempts: 6 });

try {
  throw new Error('Upstream connection refused');
} catch (err) {
  authLogger.error('Upstream request failed', { err, endpoint: '/v1/tokens' });
}
```

---

## Estándar Temporal API y Timestamps

`@co-company/logger` utiliza exclusivamente la **API TC39 Temporal** (`Temporal.Now.instant()`, `Temporal.Instant`, `Temporal.ZonedDateTime`) para todos los timestamps y mediciones de duración. Nunca se utiliza el objeto legado `Date`.

Valores soportados de `timestampFormat`:
- `'iso'` — `Temporal.Now.instant().toString()` (por defecto en modo JSON).
- `'local'` — formato local `YYYY-MM-DD HH:mm:ss.SSS` mediante `Temporal.Now.zonedDateTimeISO()`.
- `'time'` — hora local `HH:mm:ss.SSS` mediante `Temporal.Now.zonedDateTimeISO()`.
- `'epoch'` — milisegundos epoch mediante `Temporal.Now.instant().epochMilliseconds`.
- `'none'` — omite el timestamp.
- Formateador personalizado `(instant: Temporal.Instant) => string`.

---

## Adaptadores de frameworks (subpath exports opcionales)

Ninguno de los frameworks siguientes es una dependencia obligatoria; instala únicamente el framework que utilice tu servicio.

| Framework | Ruta de importación | Exportaciones |
| --- | --- | --- |
| **NestJS** | `@co-company/logger/nestjs` | `NestLoggerAdapter`, `CO_LOGGER_TOKEN`, `createNestLoggerMiddleware`, `logNestException` |
| **Express** | `@co-company/logger/express` | `createExpressContextMiddleware`, `createExpressHttpLoggerMiddleware` |
| **Fastify** | `@co-company/logger/fastify` | `registerFastifyLoggerHooks` |
| **Koa** | `@co-company/logger/koa` | `createKoaLoggerMiddleware` |
| **Hono** | `@co-company/logger/hono` | `createHonoLoggerMiddleware` |
| **Compatibilidad** | `@co-company/logger/adapters/compat` | `createPinoCompatLogger`, `createMediaServerCompatLogger` |
| **Transportes** | `@co-company/logger/transports` | `ConsoleTransport`, `StreamTransport`, `FileTransport`, `RotatingFileTransport`, `MemoryTransport`, `CallbackTransport` |
| **Seguridad** | `@co-company/logger/security` | `redactData`, `sanitizeString`, `sanitizeUrl`, `createRedactor` |
| **Contexto** | `@co-company/logger/context` | `LogContextStore`, `defaultLogContext`, `runWithLogContext`, `getLogContext` |

---

## Documentación

- [Arquitectura y Diseño de Seguridad](./docs/ARCHITECTURE.es.md) ([English](./docs/ARCHITECTURE.md))

---

## Comandos

```bash
npm run typecheck
npm run build
npm test
npm run prepublishOnly
```
