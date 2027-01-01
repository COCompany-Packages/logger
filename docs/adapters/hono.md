> **Language:** **English** | [Español](./hono.es.md) · [Package README](../../README.md)

# Hono Adapter

```ts
import {
    createHonoLoggerMiddleware,
    type HonoContextLike,
    type HonoLoggerMiddlewareOptions,
    type HonoNext,
} from "@co-company/logger/hono";
```

> **Subpath alias:** Also exported identically from `@co-company/logger/adapters/hono`.

## Overview

The Hono adapter provides an async middleware factory (`createHonoLoggerMiddleware`) that binds per-request correlation context via `AsyncLocalStorage`, measures request latency using TC39 `Temporal`, sanitizes request URLs and correlation headers to prevent secret leakage and log injection, and emits structured HTTP access logs and unhandled error logs.

It uses structural typing (`HonoContextLike`, `HonoNext`), so it has **zero runtime dependency on `hono`**. In `package.json`, `hono` (`>=4.0.0 <5.0.0`) is declared as an optional peer dependency.

> **Runtime note:** This adapter imports `randomUUID` from `"node:crypto"`, uses `LogContextStore` backed by `"node:async_hooks"` (`AsyncLocalStorage`), and relies on TC39 `Temporal`. Use it on Node.js `>=26` (or a runtime with equivalent Node compatibility and `Temporal` support).

### When to use it

- You run a Hono v4 server on Node.js `>=26` and want automatic `correlationId` propagation across `async`/`await` handlers, services, and child loggers.
- You want structured HTTP request logs whose level automatically maps from `c.res.status` (`info` for `< 400`, `warn` for `>= 400`, `error` for `>= 500`).
- You want sensitive query parameters and URL credentials automatically redacted from both the log message and `context.path`.
- You want unhandled downstream errors logged with request metadata and `Temporal` latency before rethrowing to Hono's `app.onError(...)` handler.

### Request Lifecycle & Behavior

1. **Header extraction:** Reads `c.req.header(headerName)` using `correlationHeader.toLowerCase()` (default `"x-correlation-id"`).
2. **Correlation ID sanitization & fallback:** Passes the raw value through the internal `sanitizeCorrelationId` helper. Missing, blank, or invalid values are replaced with a newly generated `randomUUID()` from `node:crypto`.
3. **Response header echoing:** Sets the resolved ID on the response via `c.header(headerName, correlationId)`.
4. **Timer & URL sanitization:** Captures `startedAt = Temporal.Now.instant()` and pre-sanitizes `c.req.url` via the internal `resolveAdapterRedactor(targetLogger, true)` helper (calling `redactor.sanitizeUrl(c.req.url)`).
5. **Context binding:** Runs `await next()` inside `store.run({ correlationId }, async () => { ... })` so every downstream log call inherits `correlationId`.
6. **Completion logging:** If `skip?.(c)` does not return `true`, reads `const statusCode = c.res.status`, computes `durationMs = elapsedMsSince(startedAt)` (rounded to 0.01 ms), and logs `${c.req.method} ${safePath}` at `"error"` (`statusCode >= 500`), `"warn"` (`statusCode >= 400`), or `"info"` (`statusCode < 400`).
7. **Error logging:** If `next()` throws or rejects, computes `durationMs`, **always** logs `Unhandled Hono error in ${c.req.method} ${safePath}` at `"error"` with `{ method, path, durationMs, err }` (ignoring `skip`), and rethrows `err`.

---

## API Reference

### Exported Symbols (`@co-company/logger/hono`)

| Symbol | Kind | Summary |
| :--- | :--- | :--- |
| `HonoContextLike` | `interface` | Structural subset of a Hono `Context` required by the middleware. |
| `HonoNext` | `type` | Async Hono `next` continuation signature: `() => Promise<void>`. |
| `HonoLoggerMiddlewareOptions` | `interface` | Configuration options for `createHonoLoggerMiddleware`. |
| `createHonoLoggerMiddleware` | `function` | Factory returning an async Hono middleware `(c, next) => Promise<void>`. |

---

### `HonoContextLike`

Structural Hono context interface (zero runtime Hono dependency).

| Member | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `req.method` | `string` (readonly) | Yes | HTTP request method (e.g., `"GET"`, `"PATCH"`, `"POST"`). |
| `req.url` | `string` (readonly) | Yes | Full request URL (including origin and query string). Sanitized with `redactor.sanitizeUrl(c.req.url)` for both the log message and `context.path`. |
| `req.path` | `string` (readonly) | Yes | Request path without query string (useful inside custom `skip` predicates). |
| `req.header(name)` | `(name: string) => string \| undefined` | Yes | Reads a request header value by name (invoked with lowercased `correlationHeader`). |
| `res.status` | `number` (readonly) | Yes | Response HTTP status code read after `await next()` resolves. |
| `header(name, value)` | `(name: string, value: string) => void` | Yes | Sets a response header (called with the lowercased `correlationHeader` and resolved `correlationId`). |

---

### `HonoNext`

```ts
export type HonoNext = () => Promise<void>;
```

Represents the downstream Hono middleware chain continuation.

---

### `HonoLoggerMiddlewareOptions`

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger \| undefined` | Global `logger` proxy | Logger instance used to emit access and error logs and to resolve the `INTERNAL_REDACTOR`. |
| `contextStore` | `LogContextStore` | `defaultLogContext` | `AsyncLocalStorage`-backed store used to bind `{ correlationId }` for the duration of the request. |
| `correlationHeader` | `string` | `"x-correlation-id"` | Inbound and outbound header name for the correlation ID. Converted with `.toLowerCase()`. |
| `validateUuid` | `boolean` | `false` | When `true`, accepts incoming correlation IDs only if they match the UUID regex; invalid values are replaced by `randomUUID()`. |
| `skip` | `(c: HonoContextLike) => boolean` | `undefined` | Predicate evaluated **after** `await next()` succeeds. Return `true` to suppress the access log. Does **not** suppress unhandled error logs. |

---

### `createHonoLoggerMiddleware(options?)`

```ts
export function createHonoLoggerMiddleware(
    options?: HonoLoggerMiddlewareOptions,
): (c: HonoContextLike, next: HonoNext) => Promise<void>;
```

#### Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `options` | `HonoLoggerMiddlewareOptions` | `{}` | Optional middleware configuration. |

#### Return Value

Returns an async middleware `(c: HonoContextLike, next: HonoNext) => Promise<void>`.

#### Emitted Log Payloads

| Event | Level | Message Format | Metadata (`context`) / Error |
| :--- | :--- | :--- | :--- |
| Response `statusCode < 400` | `"info"` | `${c.req.method} ${safePath}` | `{ method, path: safePath, statusCode, durationMs }` |
| Response `400 <= statusCode < 500` | `"warn"` | `${c.req.method} ${safePath}` | `{ method, path: safePath, statusCode, durationMs }` |
| Response `statusCode >= 500` | `"error"` | `${c.req.method} ${safePath}` | `{ method, path: safePath, statusCode, durationMs }` |
| Thrown/rejected error in `next()` | `"error"` | `Unhandled Hono error in ${c.req.method} ${safePath}` | `{ method, path: safePath, durationMs }` plus `err` serialized as top-level `record.error` |

#### Error Behavior

`createHonoLoggerMiddleware` does **not** swallow errors. When `next()` throws or rejects, it logs the error once with `method`, sanitized `path`, `durationMs`, and `err`, then rethrows the original error unchanged so Hono's `app.onError(...)` handler can produce the HTTP response.

---

### Internal Shared Adapter Behavior (`src/adapters/shared.ts`)

> The helpers below are internal to `@co-company/logger` and are **not** exported from `@co-company/logger/hono`. They are documented here because Hono's security behavior depends directly on them.

| Internal Helper | Behavior |
| :--- | :--- |
| `sanitizeCorrelationId(raw, options?)` | Returns `undefined` if `raw` is empty or whitespace-only after `.trim()`. When `options?.validateUuid` is `true`, validates against `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`. Otherwise validates against `/^[A-Za-z0-9._:/-]{1,128}$/` (rejects CR/LF, spaces, control characters, and values longer than 128 chars). |
| `resolveAdapterRedactor(targetLogger, sanitizeQuery = true)` | Reads `targetLogger[Symbol.for("@co-company/logger/internal-redactor")]`. If absent (e.g., a custom `Logger` wrapper), falls back to `createRedactor({ redactUrls: true })`. Hono always passes `sanitizeQuery = true`, so URL credentials and sensitive query parameters (`token`, `access_token`, `api_key`, `password`, `secret`, `stream_key`, etc.) are replaced with the redactor's replacement string (`"[REDACTED]"` by default). |

---

## Examples

### 1. Quick Start with Hono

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

### 2. Custom Options: Strict UUID Validation, Health-Check Skipping, and Child Logger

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
        correlationHeader: "X-Trace-Correlation", // lowercased internally
        validateUuid: true,
        skip: (c) => c.req.path === "/healthz" || c.req.path.startsWith("/static/"),
    }),
);

app.get("/healthz", (c) => c.text("ok"));

app.post("/v1/users", (c) => {
    requestContext.set({ tenantId: "tenant-west" });
    baseLogger.child({ module: "users" }).info("Created user", {
        createdOn: Temporal.Now.plainDateISO().toString(),
    });
    return c.json({ created: true }, 201);
});
```

### 3. Error Handling with Hono `app.onError`

Because `createHonoLoggerMiddleware` logs and rethrows unhandled errors (even when `skip` would match the route), Hono's `app.onError` stays responsible solely for building the HTTP error response.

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

### 4. Testing Without Runtime Hono (Structural Mock + `MemoryTransport`)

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
