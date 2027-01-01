> **Language:** **English** | [Español](./fastify.es.md) · [Package README](../../README.md)

# `@co-company/logger/fastify`

Zero-dependency Fastify (`>=4.0.0 <6.0.0`) adapter that registers `onRequest`, `onResponse`, and `onError` lifecycle hooks for correlation ID propagation (`AsyncLocalStorage`), TC39 `Temporal` latency measurement, sanitized URL logging, and structured error logging.

```ts
import {
  registerFastifyLoggerHooks,
  type FastifyInstanceLike,
  type FastifyLoggerPluginOptions,
  type FastifyReplyLike,
  type FastifyRequestLike,
} from '@co-company/logger/fastify';
```

> **Alias subpath:** Also exported as `@co-company/logger/adapters/fastify`.

---

## Overview & When to Use It

All Fastify interfaces in `@co-company/logger/fastify` are **structural** (`FastifyInstanceLike`, `FastifyRequestLike`, `FastifyReplyLike`), so this adapter requires **zero runtime dependency on `fastify`**.

Use this adapter when you want to:

- Attach structured `@co-company/logger` request/response/error logging directly to a Fastify instance without replacing or fighting Fastify's plugin encapsulation.
- Automatically propagate correlation IDs from incoming headers, falling back to `request.id` and finally `randomUUID()`.
- Track exact request durations with a `WeakMap<FastifyRequestLike, Temporal.Instant>` (zero mutation of `request` objects).
- Automatically redact credentials and sensitive query parameters in logged URLs using your logger's redactor.

### Peer Dependency

| Package | Version Range | Optional |
| --- | --- | --- |
| `fastify` | `>=4.0.0 <6.0.0` | Yes |

---

## API Reference

### Structural Interfaces

#### `FastifyRequestLike`

| Property | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `string` | No | Fastify-generated request ID used as fallback correlation ID if the header is missing or invalid. |
| `method` | `string` | Yes | HTTP method (e.g., `'GET'`, `'POST'`). |
| `url` | `string` | Yes | Full request URL (always sanitized before logging). |
| `ip` | `string` | No | Client IP address (included on the structural shape; not logged automatically by `registerFastifyLoggerHooks`). |
| `headers` | `Readonly<Record<string, string \| string[] \| undefined>>` | Yes | Lowercased HTTP request headers map. |

#### `FastifyReplyLike`

| Property | Type | Required | Description |
| --- | --- | --- | --- |
| `statusCode` | `number` | Yes | HTTP response status code. |
| `header` | `(name: string, value: string) => unknown` | Yes | Method called to write the correlation ID header to the response. |

#### `FastifyInstanceLike`

Overloaded interface matching Fastify's `addHook(...)` signatures:

```ts
export interface FastifyInstanceLike {
  addHook(
    name: 'onRequest',
    hook: (request: FastifyRequestLike, reply: FastifyReplyLike, done: (err?: Error) => void) => void,
  ): unknown;
  addHook(
    name: 'onResponse',
    hook: (request: FastifyRequestLike, reply: FastifyReplyLike, done: (err?: Error) => void) => void,
  ): unknown;
  addHook(
    name: 'onError',
    hook: (
      request: FastifyRequestLike,
      reply: FastifyReplyLike,
      error: Error,
      done: () => void,
    ) => void,
  ): unknown;
}
```

---

### Options Interface

#### `FastifyLoggerPluginOptions`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `logger` | `Logger \| undefined` | `defaultLogger` (`@co-company/logger`) | Target logger instance. Automatically defaults to the package's global logger when omitted. |
| `contextStore` | `LogContextStore` | `defaultLogContext` | `AsyncLocalStorage` store used to bind `{ correlationId }` via `store.run(context, () => done())`. |
| `correlationHeader` | `string` | `'x-correlation-id'` | Incoming/outgoing header name (lowercased internally). |
| `validateUuid` | `boolean` | `false` | When `true`, requires UUID syntax (`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`). When `false`, accepts safe correlation IDs matching `^[A-Za-z0-9._:/-]{1,128}$`. |
| `skip` | `(request: FastifyRequestLike) => boolean` | `undefined` | Predicate evaluated during `onResponse`; return `true` to suppress access logging for that request. Note: `onError` is **not** skipped by `skip`. |

---

### Functions

| Signature | Parameters & Defaults | Returns | Thrown Errors | Description |
| --- | --- | --- | --- | --- |
| `registerFastifyLoggerHooks(fastify: FastifyInstanceLike, options?: FastifyLoggerPluginOptions): void` | `options = {}` | `void` | None | Registers `onRequest`, `onResponse`, and `onError` hooks on `fastify`. |

#### Hook-by-Hook Behavior

| Hook | Behavior | Logged Message & Metadata |
| --- | --- | --- |
| `onRequest` | Resolves `correlationId` in priority order: (1) sanitized `request.headers[headerName]` (handles `string` and `string[]`), (2) sanitized `request.id`, (3) `randomUUID()`. Sets `reply.header(headerName, correlationId)`. Records `Temporal.Now.instant()` in an internal `WeakMap`. Calls `store.run({ correlationId }, () => done())`. | None |
| `onResponse` | If `options.skip?.(request)` returns `true`, calls `done()` immediately. Otherwise retrieves `startedAt` from the `WeakMap` (falling back to `Temporal.Now.instant()`), computes `durationMs = elapsedMsSince(startedAt)`, sanitizes `request.url` via the logger's redactor, picks level (`error` for `>=500`, `warn` for `>=400`, `info` otherwise), logs, and calls `done()`. | Message: `` `${request.method} ${path}` ``<br>Meta: `{ method, path, statusCode, durationMs }` |
| `onError` | Sanitizes `request.url` via the logger's redactor, logs at `'error'`, and calls `done()`. | Message: `` `Unhandled Fastify error in ${request.method} ${path}` ``<br>Meta: `{ method, path, err: error }` |

---

### Shared Internal Behavior (`src/adapters/shared.ts`)

- **Correlation ID sanitization:** Trims whitespace and rejects empty values. With `validateUuid: true`, enforces UUID syntax (`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`). With `validateUuid: false`, enforces `^[A-Za-z0-9._:/-]{1,128}$`.
- **URL redaction:** Always enabled (`resolveAdapterRedactor(targetLogger, true)`). Reuses the logger's attached internal redactor (`INTERNAL_REDACTOR`) when present so custom redaction keys/patterns apply to URL query parameters too; otherwise creates a default redactor with `{ redactUrls: true }`.
- **No `finish`/`close` listener needed:** Unlike Express and NestJS middleware, Fastify invokes `onResponse` natively when a response completes, so `registerFastifyLoggerHooks` does not attach raw socket listeners.

---

## Usage Examples

### 1. Quick Start — Fastify Server Setup

```ts
import Fastify from 'fastify';
import { configureLogger } from '@co-company/logger';
import { registerFastifyLoggerHooks } from '@co-company/logger/fastify';

configureLogger({
  project: 'payments-platform',
  service: 'ledger-api',
  environment: 'production',
  level: 'info',
  format: 'json',
});

const fastify = Fastify({ logger: false });

registerFastifyLoggerHooks(fastify);

fastify.get('/api/health', async () => ({
  status: 'ok',
  checkedAt: Temporal.Now.instant().toString(),
}));

await fastify.listen({ port: 3000, host: '0.0.0.0' });
```

### 2. Custom Logger, Correlation Header & Skipping Health Probes

```ts
import Fastify from 'fastify';
import { createLogger } from '@co-company/logger';
import { LogContextStore } from '@co-company/logger/context';
import { registerFastifyLoggerHooks } from '@co-company/logger/fastify';

const fastify = Fastify({ logger: false });
const contextStore = new LogContextStore();

const httpLogger = createLogger({
  service: 'billing-gateway',
  module: 'fastify-http',
  level: 'info',
  format: 'json',
  contextStore,
  redaction: {
    keys: ['apiToken', 'clientSecret'],
  },
});

registerFastifyLoggerHooks(fastify, {
  logger: httpLogger,
  contextStore,
  correlationHeader: 'x-request-id',
  validateUuid: true,
  skip: (request) => request.url === '/healthz' || request.url.startsWith('/metrics'),
});
```

### 3. Encapsulated Registration & Structured Error Handling

```ts
import Fastify from 'fastify';
import { getLogContext } from '@co-company/logger/context';
import { logger } from '@co-company/logger';
import { registerFastifyLoggerHooks } from '@co-company/logger/fastify';

const fastify = Fastify({ logger: false });

registerFastifyLoggerHooks(fastify);

fastify.setErrorHandler((error, _request, reply) => {
  // onError hook already logs the structured error with sanitized path
  const ctx = getLogContext();
  reply.status(500).send({
    error: 'Internal server error',
    correlationId: ctx?.correlationId,
    message: error.message,
  });
});

fastify.get('/api/invoices/:id', async (request) => {
  const { id } = request.params as { id: string };
  logger.info('Loading invoice', { invoiceId: id });
  return { invoiceId: id, retrievedAt: Temporal.Now.instant().toString() };
});
```

### 4. Unit Testing with a Structural Fastify Stub

Because `registerFastifyLoggerHooks` depends only on `FastifyInstanceLike`, you can test hooks without booting a real HTTP server.

```ts
import { describe, expect, it } from 'vitest';
import { MemoryTransport, createLogger } from '@co-company/logger';
import {
  registerFastifyLoggerHooks,
  type FastifyInstanceLike,
  type FastifyReplyLike,
  type FastifyRequestLike,
} from '@co-company/logger/fastify';

describe('registerFastifyLoggerHooks', () => {
  it('propagates correlationId and logs sanitized URL on response', () => {
    const memory = new MemoryTransport();
    const testLogger = createLogger({
      service: 'fastify-spec',
      environment: 'test',
      level: 'info',
      transports: [memory],
    });

    const hooks = new Map<string, (...args: unknown[]) => void>();
    const fakeFastify: FastifyInstanceLike = {
      addHook(name: string, hook: (...args: unknown[]) => void) {
        hooks.set(name, hook);
      },
    };

    registerFastifyLoggerHooks(fakeFastify, { logger: testLogger });

    const req: FastifyRequestLike = {
      id: 'req-42',
      method: 'GET',
      url: '/api/stream?token=super-secret&page=1',
      headers: { 'x-correlation-id': 'trace-abc-123' },
    };
    const headers = new Map<string, string>();
    const reply: FastifyReplyLike = {
      statusCode: 200,
      header(name, value) {
        headers.set(name, value);
      },
    };

    hooks.get('onRequest')?.(req, reply, () => {
      hooks.get('onResponse')?.(req, reply, () => undefined);
    });

    expect(headers.get('x-correlation-id')).toBe('trace-abc-123');
    expect(memory.records).toHaveLength(1);
    expect(memory.records[0]?.context?.path).toBe('/api/stream?token=[REDACTED]&page=1');
  });
});
```

---

## See Also

- [Package README](../../README.md)
- [Architecture Overview](../ARCHITECTURE.md)
- [`@co-company/logger/express`](./express.md)
- [`@co-company/logger/nestjs`](./nestjs.md)
