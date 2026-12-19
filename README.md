# `@co-company/logger`

> **Language:** **English** | [Español](./README.es.md)

Centralized, zero-dependency, **Temporal-native**, security-first structured logging library for **C. O. Company** Node.js services and web frameworks.

- **Runtime requirement:** `Node.js >= 26.0.0` (uses native TC39 `Temporal` API — **zero `Date` usage**).
- **Zero production dependencies** in the core engine.
- **6 log levels:** `trace`, `debug`, `info`, `warn`, `error`, `fatal` (+ `silent`).
- **Built-in secret redaction:** deep key/pattern redaction, Bearer/JWT masking, URL credential scrubbing, query-string scrubbing, and CRLF/ANSI log-forging protection.
- **Automatic request correlation:** `AsyncLocalStorage` context preserved across `.child()` loggers.
- **Pluggable transports & observability presets:** `standard`, `gcp` (Cloud Logging), and `otel` (OpenTelemetry).
- **Optional zero-coupling framework adapters:** Express, NestJS, Fastify, Koa, Hono, and Pino/Media Server compatibility wrappers.

---

## Installation

```bash
npm install @co-company/logger
```

---

## Quick Start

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

## Temporal API & Timestamps

`@co-company/logger` uses exclusively the **TC39 Temporal API** (`Temporal.Now.instant()`, `Temporal.Instant`, `Temporal.ZonedDateTime`) for all timestamps and elapsed duration measurements. Legacy JavaScript `Date` is never used.

Supported `timestampFormat` values:
- `'iso'` — `Temporal.Now.instant().toString()` (default in JSON mode).
- `'local'` — local `YYYY-MM-DD HH:mm:ss.SSS` via `Temporal.Now.zonedDateTimeISO()`.
- `'time'` — local `HH:mm:ss.SSS` via `Temporal.Now.zonedDateTimeISO()`.
- `'epoch'` — epoch milliseconds via `Temporal.Now.instant().epochMilliseconds`.
- `'none'` — omit timestamp.
- Custom formatter `(instant: Temporal.Instant) => string`.

---

## Framework Adapters (Optional Subpath Exports)

None of the frameworks below are required dependencies; install only the framework your service uses.

| Framework | Import Path | Exports |
| --- | --- | --- |
| **NestJS** | `@co-company/logger/nestjs` | `NestLoggerAdapter`, `CO_LOGGER_TOKEN`, `createNestLoggerMiddleware`, `logNestException` |
| **Express** | `@co-company/logger/express` | `createExpressContextMiddleware`, `createExpressHttpLoggerMiddleware` |
| **Fastify** | `@co-company/logger/fastify` | `registerFastifyLoggerHooks` |
| **Koa** | `@co-company/logger/koa` | `createKoaLoggerMiddleware` |
| **Hono** | `@co-company/logger/hono` | `createHonoLoggerMiddleware` |
| **Compatibility** | `@co-company/logger/adapters/compat` | `createPinoCompatLogger`, `createMediaServerCompatLogger` |
| **Transports** | `@co-company/logger/transports` | `ConsoleTransport`, `StreamTransport`, `FileTransport`, `RotatingFileTransport`, `MemoryTransport`, `CallbackTransport` |
| **Security** | `@co-company/logger/security` | `redactData`, `sanitizeString`, `sanitizeUrl`, `createRedactor` |
| **Context** | `@co-company/logger/context` | `LogContextStore`, `defaultLogContext`, `runWithLogContext`, `getLogContext` |

### NestJS Example

```ts
import { NestFactory } from '@nestjs/core';
import { createLogger } from '@co-company/logger';
import { NestLoggerAdapter, CO_LOGGER_TOKEN, createNestLoggerMiddleware } from '@co-company/logger/nestjs';

const rootLogger = createLogger({ project: 'co-platform', service: 'billing-api' });
const app = await NestFactory.create(AppModule, {
  logger: new NestLoggerAdapter(rootLogger),
});
app.use(createNestLoggerMiddleware({ logger: rootLogger }));
```

### Fastify / Koa / Hono Examples

```ts
import { registerFastifyLoggerHooks } from '@co-company/logger/fastify';
import { createKoaLoggerMiddleware } from '@co-company/logger/koa';
import { createHonoLoggerMiddleware } from '@co-company/logger/hono';

// Fastify
registerFastifyLoggerHooks(fastify, { logger });

// Koa
koaApp.use(createKoaLoggerMiddleware({ logger }));

// Hono
honoApp.use('*', createHonoLoggerMiddleware({ logger }));
```

---

## Documentation

- [Architecture & Security Design](./docs/ARCHITECTURE.md) ([Español](./docs/ARCHITECTURE.es.md))

---

## Scripts

```bash
npm run typecheck
npm run build
npm test
npm run prepublishOnly
```
