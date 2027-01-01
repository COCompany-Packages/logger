# `@co-company/logger`

> **Language:** **English** | [Español](./README.es.md)

Centralized, structured, **TC39 Temporal-native**, zero-dependency logging system for **C. O. Company** across Node.js `>=26`, browsers, and Angular `>=22 <24`.

- **Zero runtime dependencies** & dual **ESM + CJS** exports with `.d.ts` declarations.
- **100 % TC39 `Temporal` API** (zero legacy `Date` usage anywhere).
- **Automatic PII / secret redaction** (`password`, `token`, `authorization`, `apiKey`, `cookie`, credit cards, JWTs, control-character log-injection stripping).
- **Configurable & silenceable externally** (`setLevel()`, `setTransports()`, `silence()`, `configureDefaultLogger()`, `silenceDefaultLogger()`).
- **Browser-safe entrypoint** (`@co-company/logger/browser`) with zero `node:*` imports + **Angular DI adapter** (`@co-company/logger/angular`).
- **Optional framework adapters** for Express, NestJS, Fastify, Koa, Hono, and Angular.

---

## Installation

```bash
npm install @co-company/logger
```

**Requirements:** `Node.js >= 26.0.0` (native TC39 `Temporal`). Optional peer dependencies are only needed if you use their respective framework adapter (`@angular/core >=22.0.0 <24.0.0`, `@nestjs/common`, `express`, `fastify`, `koa`, `hono`).

---

## Subpath Exports

| Subpath | Purpose |
| --- | --- |
| `@co-company/logger` | Core Node.js logger (`logger`, `configureLogger`, `getLogger`, `isLoggerConfigured`, `resetLogger`, `createLogger`, `createLogInterceptor`, `CoLogger`, `getDefaultLogger`, `configureDefaultLogger`, `silenceDefaultLogger`), levels, formatters, redactor, serializers, context store, and all transports |
| `@co-company/logger/browser` | Browser / SSR / Web Worker entrypoint (`browserLogger`, `logger`, `configureBrowserLogger`, `getBrowserLogger`, `resetBrowserLogger`, `createBrowserLogger`, `createLogInterceptor`, `BrowserConsoleTransport`, `MemoryTransport`, `CallbackTransport`) — zero `node:*` imports |
| `@co-company/logger/angular` | Angular `>=22 <24` DI integration (`CO_LOGGER_TOKEN`, `provideCoLogger`, `createAngularLogger`) |
| `@co-company/logger/transports` | Standalone transports (`ConsoleTransport`, `BrowserConsoleTransport`, `FileTransport`, `RotatingFileTransport`, `StreamTransport`, `CallbackTransport`, `MemoryTransport`) |
| `@co-company/logger/security` | Redactor utilities (`createRedactor`, `DEFAULT_SENSITIVE_KEYS`, `DEFAULT_SENSITIVE_KEY_PATTERNS`) |
| `@co-company/logger/context` | `AsyncLocalStorage`-backed request context (`LogContextStore`, `runWithLogContext`, `getLogContext`, `updateLogContext`) |
| `@co-company/logger/express` | Express request logging & correlation middleware (`createExpressLoggerMiddleware`) |
| `@co-company/logger/nestjs` | NestJS `LoggerService` adapter (`NestCoLogger`, `createNestLogger`) |
| `@co-company/logger/fastify` | Fastify logger hooks & bridge (`createFastifyLoggerPlugin`) |
| `@co-company/logger/koa` | Koa request logging middleware (`createKoaLoggerMiddleware`) |
| `@co-company/logger/hono` | Hono request logging middleware (`createHonoLoggerMiddleware`) |

---

## 1. Creating & Configuring a Logger

`createLogger(config)` creates an isolated logger instance configured per service and environment (`development`, `test`, `production`).

### Log Levels
Ordered from lowest to highest severity:
`trace` → `debug` → `info` → `warn` → `error` → `fatal` (plus `silent` to mute all output).

```ts
import { createLogger } from '@co-company/logger';

const logger = createLogger({
  project: 'billing-platform',
  service: 'invoices-api',
  module: 'checkout',
  version: '2.1.0',
  environment: 'production', // 'development' | 'test' | 'production'
  level: 'info',             // 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal' | 'silent'
  format: 'json',            // 'pretty' | 'json' | custom LogFormatter
  jsonPreset: 'standard',    // 'standard' | 'otel'
  timestamp: 'iso',          // 'iso' | 'local' | 'time' | 'epochMs' | 'none'
  colors: 'auto',            // true | false | 'auto'
  defaultContext: { region: 'us-east-1' },
});

logger.info('Invoice issued', { invoiceId: 'inv_102', amount: 49.99 });
logger.warn('Payment gateway slow response', { latencyMs: 1420 });
logger.error('Failed to charge customer', { err: new Error('Card declined'), customerId: 'cus_9' });
```

### Global App-Wide Logger & Log Interceptors (`configureLogger`, `logger`, `createLogInterceptor`)
Configure a single shared logger once in `root.ts` / `main.ts` (including `interceptors`, `transports`, `redaction`, and `defaultContext`) and import `logger` (or create module-level `logger.child({ module })`) from any file. Independent `createLogger(...)` instances stay isolated; framework adapters (`express`, `fastify`, `koa`, `hono`, `nestjs`, `angular`) automatically default to the global logger when `logger` is omitted.

```ts
// root.ts (once at startup)
import { configureLogger, createLogInterceptor } from '@co-company/logger';

configureLogger({
  service: 'orders-api',
  level: 'info',
  interceptors: [
    createLogInterceptor((record) => ({
      ...record,
      context: { ...(record.context ?? {}), region: 'us-central1' },
    }), { name: 'region-tag' }),
    createLogInterceptor((record) => (record.message.includes('healthz') ? false : record), {
      name: 'drop-healthz',
    }),
  ],
});

// users.service.ts (safe even when imported before `configureLogger` runs)
import { logger } from '@co-company/logger';

const log = logger.child({ module: 'users' });
log.info('User updated', { userId: 'u-1' });
```

### Environment Presets & Env Resolution
`resolveConfigFromEnv(env)` reads standard environment variables (`NODE_ENV`, `LOG_LEVEL`, `LOG_FORMAT`, `LOG_COLORS`, `SERVICE_NAME`) and merges them with `ENVIRONMENT_PRESETS`:

```ts
import { createLogger, resolveConfigFromEnv } from '@co-company/logger';

const logger = createLogger({
  ...resolveConfigFromEnv(process.env),
  service: 'orders-worker',
});
```

---

## 2. Child Loggers, External Control & Silencing

Every logger supports creating scoped child loggers (`child(bindings)`) and changing level, transports, or silencing at runtime:

```ts
const authLogger = logger.child({ module: 'auth', tenantId: 'co-01' });
authLogger.info('Session started', { userId: 'usr_42' });

// Change verbosity dynamically (e.g., debug a live incident)
logger.setLevel('debug');

// Swap destinations dynamically
logger.setTransports([customTransport]);

// Mute all output (useful in tests or quiet CLI runs)
logger.silence();
```

### Shared Default Logger
When utility modules share a default singleton logger, configure or silence it once at app startup:

```ts
import {
  configureDefaultLogger,
  getDefaultLogger,
  silenceDefaultLogger,
} from '@co-company/logger';

configureDefaultLogger({ service: 'my-service', level: 'info', format: 'pretty' });
getDefaultLogger().info('Application booted');

// In unit tests:
silenceDefaultLogger();
```

---

## 3. Request Context Propagation (`AsyncLocalStorage`)

`@co-company/logger/context` automatically attaches `requestId`, `correlationId`, `userId`, or custom fields to every log emitted inside an async call tree without passing the logger through every function parameter.

```ts
import { createLogger } from '@co-company/logger';
import { runWithLogContext, updateLogContext } from '@co-company/logger/context';

const logger = createLogger({ service: 'payments-api' });

await runWithLogContext({ correlationId: 'corr-987', requestId: 'req-123' }, async () => {
  logger.info('Validating cart'); // automatically includes correlationId & requestId
  updateLogContext({ userId: 'usr_77' });
  logger.info('Charging card');   // now also includes userId
});
```

---

## 4. Transports

All transports implement `LogTransport` (`{ name, minLevel?, format?, log(record, formatted), flush?(), close?() }`):

| Transport | Description |
| --- | --- |
| `ConsoleTransport` | Writes to `process.stdout` / `process.stderr` in Node.js (supports pretty ANSI colors or JSON). |
| `BrowserConsoleTransport` | Browser/DevTools safe transport (`console.debug/info/warn/error` isolated internally with optional custom `sink`). |
| `FileTransport` | Appends formatted records to a file on disk. |
| `RotatingFileTransport` | Size-based rotating file transport (`maxSizeBytes`, `maxFiles`). |
| `StreamTransport` | Writes to any Node.js `Writable` stream. |
| `CallbackTransport` | Forwards each `(record, formatted)` to a custom callback (e.g., Sentry, Datadog, Loki). |
| `MemoryTransport` | Captures `{ record, formatted }` entries in memory — ideal for Vitest assertions. |

```ts
import {
  createLogger,
  ConsoleTransport,
  RotatingFileTransport,
  CallbackTransport,
} from '@co-company/logger';

const logger = createLogger({
  service: 'media-gateway',
  transports: [
    new ConsoleTransport({ minLevel: 'info' }),
    new RotatingFileTransport({
      filePath: './logs/app.log',
      maxSizeBytes: 10 * 1024 * 1024,
      maxFiles: 5,
      minLevel: 'warn',
    }),
    new CallbackTransport({
      minLevel: 'error',
      onLog: (record) => {
        // Forward critical events to an external monitoring endpoint
      },
    }),
  ],
});
```

---

## 5. Automatic Security Redaction & Serialization

By default, `createRedactor` masks sensitive keys (case-insensitive & pattern-matched: `password`, `token`, `secret`, `authorization`, `apiKey`, `cookie`, `creditCard`, `ssn`, etc.), masks embedded JWT/Bearer strings, and neutralizes newline log injection.

```ts
import { createLogger, createRedactor } from '@co-company/logger';

const logger = createLogger({
  service: 'auth-api',
  redaction: {
    keys: ['pinCode', 'nationalId'],
    replacement: '[MASKED]',
  },
});

logger.info('Login attempt', {
  email: 'user@example.com',
  password: 'super-secret-password', // logged as "[MASKED]"
  pinCode: '1234',                   // logged as "[MASKED]"
});

// Standalone redactor usage:
const redactor = createRedactor({ keys: ['iban'] });
const safePayload = redactor.redact({ iban: 'ES9121000418450200051332', user: 'ana' });
```

Circular references, `BigInt`, `Map`, `Set`, `Error` causes, and stack traces are safely serialized via `serializeValue`, `serializeError`, and `safeJsonStringify`.

---

## 6. Browser & Angular (`>=22 <24`) Usage

Use `@co-company/logger/browser` in browser apps (zero `node:*` imports) or `@co-company/logger/angular` directly in Angular DI:

```ts
import { createBrowserLogger, MemoryTransport } from '@co-company/logger/browser';

const browserLogger = createBrowserLogger({
  service: 'web-portal',
  level: 'info',
});
browserLogger.info('Route rendered', { path: '/dashboard' });
```

```ts
// Angular >= 22 (<24) standalone app config
import { provideCoLogger, CO_LOGGER_TOKEN } from '@co-company/logger/angular';

export const appConfig = {
  providers: [
    provideCoLogger({ service: 'admin-ui', level: 'warn' }),
  ],
};
```

---

## 7. Backend Framework Adapters

### Express
```ts
import express from 'express';
import { createLogger } from '@co-company/logger';
import { createExpressLoggerMiddleware } from '@co-company/logger/express';

const app = express();
const logger = createLogger({ service: 'express-api' });
app.use(createExpressLoggerMiddleware(logger));
```

### NestJS
```ts
import { NestFactory } from '@nestjs/core';
import { createLogger } from '@co-company/logger';
import { createNestLogger } from '@co-company/logger/nestjs';

const logger = createLogger({ service: 'nest-api' });
const app = await NestFactory.create(AppModule, {
  logger: createNestLogger(logger),
});
```

### Fastify, Koa & Hono
```ts
// Fastify
import { createFastifyLoggerPlugin } from '@co-company/logger/fastify';
// Koa
import { createKoaLoggerMiddleware } from '@co-company/logger/koa';
// Hono
import { createHonoLoggerMiddleware } from '@co-company/logger/hono';
```

---

## Detailed Documentation (`docs/`)

Every module, transport, security/context helper, and framework adapter has a dedicated bilingual API guide with complete type/interface/class/function reference tables and multiple concrete examples:

| Folder | Guides |
| --- | --- |
| **Architecture** | [ARCHITECTURE](./docs/ARCHITECTURE.md) |
| **`docs/core/`** | [logger](./docs/core/logger.md) · [levels-and-time](./docs/core/levels-and-time.md) · [formatters-and-serialization](./docs/core/formatters-and-serialization.md) |
| **`docs/security-and-context/`** | [security](./docs/security-and-context/security.md) · [context](./docs/security-and-context/context.md) · [browser](./docs/security-and-context/browser.md) |
| **`docs/transports/`** | [console-and-stream](./docs/transports/console-and-stream.md) · [file](./docs/transports/file.md) · [memory-callback-browser](./docs/transports/memory-callback-browser.md) |
| **`docs/adapters/`** | [external-loggers](./docs/adapters/external-loggers.md) · [angular](./docs/adapters/angular.md) · [express](./docs/adapters/express.md) · [nestjs](./docs/adapters/nestjs.md) · [fastify](./docs/adapters/fastify.md) · [koa](./docs/adapters/koa.md) · [hono](./docs/adapters/hono.md) · [compat](./docs/adapters/compat.md) |

---

## Scripts

```bash
npm run check:policy     # Verify Node >= 26, Temporal-only (zero Date), bilingual docs
npm run typecheck        # Strict TypeScript check
npm run lint             # ESLint (no-console: error)
npm run build            # Dual ESM + CJS + DTS build
npm test                 # Vitest suite
npm run test:integration # Dual ESM/CJS & tarball smoke test
npm run docs:api         # Generate TypeDoc HTML reference in docs/api/
```
