> **Language:** **English** | [Español](./express.es.md) · [Package README](../../README.md)

# `@co-company/logger/express`

Zero-dependency Express (`>=4.18.0 <6.0.0`) adapter providing three composable middleware factories: correlation context propagation (`AsyncLocalStorage`), structured HTTP request logging with TC39 `Temporal` latency, and error logging.

```ts
import {
  createExpressContextMiddleware,
  createExpressHttpLoggerMiddleware,
  createExpressErrorLoggerMiddleware,
  type ExpressContextMiddlewareOptions,
  type ExpressErrorLoggerOptions,
  type ExpressErrorMiddleware,
  type ExpressHttpLoggerOptions,
  type ExpressMiddleware,
  type ExpressNextFunction,
  type ExpressRequestLike,
  type ExpressResponseLike,
} from '@co-company/logger/express';
```

> **Alias subpath:** Also exported as `@co-company/logger/adapters/express`.

---

## Overview & When to Use It

All request/response types in `@co-company/logger/express` are **structural** (`ExpressRequestLike`, `ExpressResponseLike`), so this adapter introduces **zero runtime dependency on `express`**.

Use this adapter when you want to:

- Propagate a validated `correlationId` (and optional custom metadata such as `tenantId`, `userId`, or `requestId`) into `AsyncLocalStorage` for the full lifecycle of every Express request.
- Log completed or aborted HTTP requests with sanitized URLs/query strings, status-based log levels, and sub-millisecond TC39 `Temporal` durations.
- Log application errors cleanly in Express's 4-argument error middleware pipeline while leaving HTTP response rendering to your own error handler.

### Recommended Middleware Order

1. `createExpressContextMiddleware(...)` — **first**, so downstream middleware, controllers, and the HTTP logger all inherit `correlationId` and extracted context.
2. `createExpressHttpLoggerMiddleware(...)` — **early**, before routes, so latency covers the entire request pipeline.
3. Application routes & handlers.
4. `createExpressErrorLoggerMiddleware(...)` — **after routes**, before your final JSON/HTML error-rendering middleware.

### Peer Dependency

| Package | Version Range | Optional |
| --- | --- | --- |
| `express` | `>=4.18.0 <6.0.0` | Yes |

---

## API Reference

### Structural Types & Interfaces

#### `ExpressRequestLike`

| Property | Type | Required | Description |
| --- | --- | --- | --- |
| `method` | `string` | Yes | HTTP method (e.g., `'GET'`, `'POST'`). |
| `path` | `string` | No | Fallback request path if `originalUrl` and `url` are undefined. |
| `originalUrl` | `string` | No | Full original request URL (preferred source for logging). |
| `url` | `string` | No | Request URL fallback after `originalUrl`. |
| `ip` | `string` | No | Client IP address (only logged when `includeIp: true`). |
| `headers` | `Readonly<Record<string, string \| string[] \| undefined>>` | Yes | Lowercased HTTP request headers map. |

#### `ExpressResponseLike`

| Property | Type | Required | Description |
| --- | --- | --- | --- |
| `statusCode` | `number` | Yes | HTTP response status code. |
| `writableEnded` | `boolean` | No | Indicates whether the response completed normally before socket close. Used internally to detect aborted connections. |
| `setHeader` | `(name: string, value: string) => unknown` | No | Optional method called to echo the correlation ID response header. |
| `on` | `(event: 'finish' \| 'close', listener: () => void) => unknown` | No | Optional event emitter hook used to log on response completion or premature disconnect. |

#### Function Types

| Type | Definition |
| --- | --- |
| `ExpressNextFunction` | `(err?: unknown) => void` |
| `ExpressMiddleware` | `(req: ExpressRequestLike, res: ExpressResponseLike, next: ExpressNextFunction) => void` |
| `ExpressErrorMiddleware` | `(err: unknown, req: ExpressRequestLike, res: ExpressResponseLike, next: ExpressNextFunction) => void` |

---

### Option Interfaces

#### `ExpressContextMiddlewareOptions`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `contextStore` | `LogContextStore` | `defaultLogContext` | `AsyncLocalStorage`-backed store used to bind request context via `store.run(context, () => next())`. |
| `correlationHeader` | `string` | `'x-correlation-id'` | Incoming request header read and outgoing response header written (lowercased internally). |
| `validateUuid` | `boolean` | `true` | When `true`, incoming header values must match UUID format (`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`). When `false`, values must match `^[A-Za-z0-9._:/-]{1,128}$`. Invalid values are replaced by `generateId()`. |
| `generateId` | `() => string` | `() => randomUUID()` | Generator invoked when the correlation header is missing, empty, or fails sanitization. |
| `extractContext` | `(req: ExpressRequestLike) => LogContext` | `undefined` | Optional extractor returning extra context fields merged before `correlationId`. Note: `correlationId` from the middleware always overrides any `correlationId` returned by `extractContext`. |

#### `ExpressHttpLoggerOptions`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `logger` | `Logger \| undefined` | `defaultLogger` (`@co-company/logger`) | Target logger instance. Automatically defaults to the package's global logger when omitted. |
| `skip` | `(req: ExpressRequestLike, res: ExpressResponseLike) => boolean` | `undefined` | Predicate evaluated when the response finishes/closes; return `true` to suppress logging that request (e.g., `/health`). |
| `customLogLevel` | `(req: ExpressRequestLike, res: ExpressResponseLike) => LogLevel` | `status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info'` | Custom function selecting the log level for the completed request. |
| `includeIp` | `boolean` | `false` | When `true` and `req.ip` is truthy, adds `ip` to the logged metadata payload. |
| `includeUserAgent` | `boolean` | `false` | When `true` and `user-agent` header is present, adds `userAgent` to the logged metadata payload. |
| `sanitizeQuery` | `boolean` | `true` | When `true`, sanitizes URL credentials and sensitive query parameters via the logger's redactor. When `false`, logs `rawPath` verbatim. |

#### `ExpressErrorLoggerOptions`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `logger` | `Logger \| undefined` | `defaultLogger` (`@co-company/logger`) | Target logger instance. |
| `isOperationalError` | `(err: unknown) => boolean` | `undefined` (defaults to `false`) | Classifies errors: when `true`, logs at `'warn'` with message `'Handled application error'` and `{ method, path, error: err }`; when `false`, logs at `'error'` with message `'Unhandled error in HTTP request'` and `{ method, path, err }`. |

---

### Middleware Factories

| Function | Parameters & Defaults | Returns | Thrown Errors | Logged Payload & Behavior |
| --- | --- | --- | --- | --- |
| `createExpressContextMiddleware(options?: ExpressContextMiddlewareOptions)` | `options = {}` | `ExpressMiddleware` | None (propagates errors thrown by `extractContext` / `next`) | Reads first non-empty trimmed value of `correlationHeader` (supporting `string` and `string[]` headers), sanitizes it, sets the response header via `res.setHeader?.(headerName, correlationId)`, merges `extractContext(req)` + `{ correlationId }`, and calls `next()` inside `store.run(...)`. |
| `createExpressHttpLoggerMiddleware(options?: ExpressHttpLoggerOptions)` | `options = {}` | `ExpressMiddleware` | None | Captures `Temporal.Now.instant()` on entry and attaches a deduplicated `finish`/`close` listener. On completion (or premature abort), checks `skip`, computes `durationMs = elapsedMsSince(startedAt)`, resolves `rawPath = req.originalUrl ?? req.url ?? req.path ?? '/'`, sanitizes URL if `sanitizeQuery` is `true`, and logs `` `${req.method} ${safePath}` `` with `{ method, path, statusCode, durationMs, ...(ip?), ...(userAgent?) }`. |
| `createExpressErrorLoggerMiddleware(options?: ExpressErrorLoggerOptions)` | `options = {}` | `ExpressErrorMiddleware` | None | Resolves `rawPath = req.originalUrl ?? req.url ?? req.path ?? '/'`, always sanitizes it (`sanitizeQuery = true`), logs operational errors at `'warn'` (`{ method, path, error: err }`) or unexpected errors at `'error'` (`{ method, path, err }`), then calls `next(err)`. |

> **Internal field difference in `createExpressErrorLoggerMiddleware`:** Operational errors store the error under metadata key `error`, whereas unhandled errors store it under `err`.

---

### Shared Internal Behavior (`src/adapters/shared.ts`)

The adapter relies on three internal helpers (not directly re-exported):

- **Correlation ID sanitization:** Trims whitespace and rejects empty values. With `validateUuid: true`, enforces UUID syntax (`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`). With `validateUuid: false`, enforces `^[A-Za-z0-9._:/-]{1,128}$` to prevent header/log injection.
- **Redactor resolution:** Reuses the logger's attached internal redactor (`INTERNAL_REDACTOR`) when present, so custom redaction keys/patterns on your logger automatically protect request URLs too. If the logger does not have one attached, falls back to `createRedactor({ redactUrls: true })`. When `sanitizeQuery: false`, uses `createRedactor({ redactUrls: false })`.
- **Single-fire `finish`/`close` listener:** If `typeof res.on === 'function'`, registers listeners for both `'finish'` and `'close'`. A boolean guard guarantees the log callback fires at most once. On `'close'`, the callback only runs if `res.writableEnded !== true` (capturing aborted client disconnects without double-logging completed responses).

---

## Usage Examples

### 1. Quick Start — Standard Express App

```ts
import express from 'express';
import { configureLogger } from '@co-company/logger';
import {
  createExpressContextMiddleware,
  createExpressHttpLoggerMiddleware,
  createExpressErrorLoggerMiddleware,
} from '@co-company/logger/express';

configureLogger({
  project: 'orders-platform',
  service: 'orders-api',
  environment: 'production',
  level: 'info',
  format: 'json',
});

const app = express();

app.use(createExpressContextMiddleware());
app.use(createExpressHttpLoggerMiddleware());

app.get('/api/orders/:orderId', (req, res) => {
  res.json({ orderId: req.params.orderId, checkedAt: Temporal.Now.instant().toString() });
});

app.use(createExpressErrorLoggerMiddleware());
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  void err;
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(3000);
```

### 2. Custom Correlation Header, Non-UUID IDs & Extra Request Context

```ts
import { LogContextStore } from '@co-company/logger/context';
import { createExpressContextMiddleware } from '@co-company/logger/express';

const requestContext = new LogContextStore();

export const correlationMiddleware = createExpressContextMiddleware({
  contextStore: requestContext,
  correlationHeader: 'x-request-id',
  // Accept trace/span-style IDs such as "edge-us1/req-8841"
  validateUuid: false,
  generateId: () => `req-${Temporal.Now.instant().epochNanoseconds.toString(36)}`,
  extractContext: (req) => {
    const tenantHeader = req.headers['x-tenant-id'];
    const tenantId = typeof tenantHeader === 'string' ? tenantHeader : undefined;
    return tenantId ? { tenantId } : {};
  },
});
```

### 3. Filtering Health Checks, Custom Log Levels & Request Metadata

```ts
import { createLogger } from '@co-company/logger';
import { createExpressHttpLoggerMiddleware } from '@co-company/logger/express';

const httpLogger = createLogger({
  service: 'gateway-api',
  module: 'http',
  level: 'info',
  format: 'json',
  redaction: {
    keys: ['sessionCode'],
  },
});

export const accessLogMiddleware = createExpressHttpLoggerMiddleware({
  logger: httpLogger,
  includeIp: true,
  includeUserAgent: true,
  sanitizeQuery: true,
  skip: (req, res) => req.path === '/healthz' && res.statusCode === 200,
  customLogLevel: (_req, res) => {
    if (res.statusCode >= 500) return 'error';
    if (res.statusCode === 404) return 'info';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
});
```

### 4. Operational vs. Unexpected Error Classification

```ts
import type { ErrorRequestHandler } from 'express';
import { createExpressErrorLoggerMiddleware } from '@co-company/logger/express';

class AppError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly operational = true,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const errorLoggerMiddleware = createExpressErrorLoggerMiddleware({
  isOperationalError: (err) => err instanceof AppError && err.operational,
});

export const errorResponder: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: 'Unexpected server error' });
};
```

---

## See Also

- [Package README](../../README.md)
- [Architecture Overview](../ARCHITECTURE.md)
- [`@co-company/logger/nestjs`](./nestjs.md)
- [`@co-company/logger/fastify`](./fastify.md)
