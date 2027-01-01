> **Language:** **English** | [Español](./koa.es.md) · [Package README](../../README.md)

# Koa Adapter

```ts
import {
    createKoaLoggerMiddleware,
    type KoaContextLike,
    type KoaLoggerMiddlewareOptions,
    type KoaNext,
} from "@co-company/logger/koa";
```

> **Subpath alias:** Also exported identically from `@co-company/logger/adapters/koa`.

## Overview

The Koa adapter provides an async middleware factory (`createKoaLoggerMiddleware`) that binds per-request correlation context via `AsyncLocalStorage`, measures request duration with TC39 `Temporal`, sanitizes URLs and correlation headers to prevent secret leakage and log injection, and emits structured HTTP access logs and unhandled error logs.

It uses structural typing (`KoaContextLike`, `KoaNext`), so it has **zero runtime dependency on `koa`**. In `package.json`, `koa` (`>=2.14.0 <4.0.0`) is declared as an optional peer dependency.

### When to use it

- You run a Koa v2/v3 HTTP server on Node.js `>=26` and want automatic `correlationId` propagation into services, repositories, and child loggers across `async`/`await` boundaries.
- You want structured HTTP request logs whose level automatically adapts to HTTP status codes (`info` for `< 400`, `warn` for `>= 400`, `error` for `>= 500`).
- You want sensitive query parameters and URL credentials automatically redacted before logs are emitted, without writing custom Koa logging code.
- You want unhandled downstream errors logged with request metadata and `Temporal`-based duration before propagating to your Koa error handler.

### Request Lifecycle & Behavior

1. **Header extraction:** Reads `ctx.headers[headerName]` using `correlationHeader.toLowerCase()` (default `"x-correlation-id"`). When a header arrives as a `string[]`, only the first element (`raw[0]`) is inspected.
2. **Correlation ID sanitization & fallback:** Passes the raw value through the internal `sanitizeCorrelationId` helper. Missing, blank, or invalid values are replaced with a newly generated `randomUUID()` from `node:crypto`.
3. **Response header echoing:** Writes the resolved ID back onto the response via `ctx.set(headerName, correlationId)`.
4. **Timer & URL sanitization:** Captures `startedAt = Temporal.Now.instant()` and pre-sanitizes `ctx.url` via the internal `resolveAdapterRedactor(targetLogger, true)` helper (calling `redactor.sanitizeUrl(ctx.url)`).
5. **Context binding:** Runs `await next()` inside `store.run({ correlationId }, async () => { ... })` so every downstream log call inherits `correlationId`.
6. **Completion logging:** If `skip?.(ctx)` does not return `true`, computes `durationMs = elapsedMsSince(startedAt)` (rounded to 0.01 ms) and logs `${ctx.method} ${safePath}` at `"error"` (`status >= 500`), `"warn"` (`status >= 400`), or `"info"` (`status < 400`).
7. **Error logging:** If `next()` throws or rejects, computes `durationMs`, **always** logs `Unhandled Koa error in ${ctx.method} ${safePath}` at `"error"` with `{ method, path, durationMs, err }` (ignoring `skip`), and rethrows `err`.

---

## API Reference

### Exported Symbols (`@co-company/logger/koa`)

| Symbol | Kind | Summary |
| :--- | :--- | :--- |
| `KoaContextLike` | `interface` | Structural subset of a Koa `Context` required by the middleware. |
| `KoaNext` | `type` | Async Koa `next` continuation signature: `() => Promise<unknown>`. |
| `KoaLoggerMiddlewareOptions` | `interface` | Configuration options for `createKoaLoggerMiddleware`. |
| `createKoaLoggerMiddleware` | `function` | Factory returning an async Koa middleware `(ctx, next) => Promise<void>`. |

---

### `KoaContextLike`

Structural Koa context interface (zero runtime Koa dependency).

| Member | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `method` | `string` (readonly) | Yes | HTTP request method (e.g., `"GET"`, `"POST"`, `"DELETE"`). |
| `url` | `string` (readonly) | Yes | Raw request URL including query string. Sanitized with `redactor.sanitizeUrl(ctx.url)` before logging. |
| `path` | `string \| undefined` (readonly) | No | Optional request path without query string (useful inside custom `skip` predicates). Not used for the logged `path` field—the middleware logs the sanitized `ctx.url`. |
| `status` | `number` (readonly) | Yes | Final HTTP response status code read after `await next()` resolves. |
| `headers` | `Readonly<Record<string, string \| string[] \| undefined>>` (readonly) | Yes | Request headers map keyed by lowercase header name (matching Node.js `http.IncomingMessage.headers` and Koa). |
| `set(field, value)` | `(field: string, value: string) => void` | Yes | Sets a response header (called with the lowercased `correlationHeader` and resolved `correlationId`). |

---

### `KoaNext`

```ts
export type KoaNext = () => Promise<unknown>;
```

Represents the downstream Koa middleware chain continuation. Any resolved return value is ignored; any thrown/rejected error is logged and rethrown.

---

### `KoaLoggerMiddlewareOptions`

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `logger` | `Logger \| undefined` | Global `logger` proxy | Logger instance used to emit access and error logs and to resolve the `INTERNAL_REDACTOR`. |
| `contextStore` | `LogContextStore` | `defaultLogContext` | `AsyncLocalStorage`-backed store used to bind `{ correlationId }` for the duration of the request. |
| `correlationHeader` | `string` | `"x-correlation-id"` | Inbound and outbound header name for the correlation ID. Converted with `.toLowerCase()`. |
| `validateUuid` | `boolean` | `false` | When `true`, accepts incoming correlation IDs only if they match the UUID regex; invalid values are replaced by `randomUUID()`. |
| `skip` | `(ctx: KoaContextLike) => boolean` | `undefined` | Predicate evaluated **after** `await next()` succeeds. Return `true` to suppress the access log. Does **not** suppress unhandled error logs. |

---

### `createKoaLoggerMiddleware(options?)`

```ts
export function createKoaLoggerMiddleware(
    options?: KoaLoggerMiddlewareOptions,
): (ctx: KoaContextLike, next: KoaNext) => Promise<void>;
```

#### Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `options` | `KoaLoggerMiddlewareOptions` | `{}` | Optional middleware configuration. |

#### Return Value

Returns an async middleware `(ctx: KoaContextLike, next: KoaNext) => Promise<void>`.

#### Emitted Log Payloads

| Event | Level | Message Format | Metadata (`context`) / Error |
| :--- | :--- | :--- | :--- |
| Response `status < 400` | `"info"` | `${ctx.method} ${safePath}` | `{ method, path: safePath, statusCode: ctx.status, durationMs }` |
| Response `400 <= status < 500` | `"warn"` | `${ctx.method} ${safePath}` | `{ method, path: safePath, statusCode: ctx.status, durationMs }` |
| Response `status >= 500` | `"error"` | `${ctx.method} ${safePath}` | `{ method, path: safePath, statusCode: ctx.status, durationMs }` |
| Thrown/rejected error in `next()` | `"error"` | `Unhandled Koa error in ${ctx.method} ${safePath}` | `{ method, path: safePath, durationMs }` plus `err` serialized as top-level `record.error` |

#### Error Behavior

`createKoaLoggerMiddleware` does **not** swallow errors. When `next()` throws or rejects, it logs the error once with `method`, sanitized `path`, `durationMs`, and `err`, then rethrows the original error unchanged so Koa's `app.on("error", ...)` or an outer error-handling middleware can format the HTTP response.

---

### Internal Shared Adapter Behavior (`src/adapters/shared.ts`)

> The helpers below are internal to `@co-company/logger` and are **not** exported from `@co-company/logger/koa`. They are documented here because Koa's security behavior depends directly on them.

| Internal Helper | Behavior |
| :--- | :--- |
| `sanitizeCorrelationId(raw, options?)` | Returns `undefined` if `raw` is empty or whitespace-only after `.trim()`. When `options?.validateUuid` is `true`, validates against `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`. Otherwise validates against `/^[A-Za-z0-9._:/-]{1,128}$/` (rejects CR/LF, spaces, control characters, and values longer than 128 chars). |
| `resolveAdapterRedactor(targetLogger, sanitizeQuery = true)` | Reads `targetLogger[Symbol.for("@co-company/logger/internal-redactor")]`. If absent (e.g., a custom `Logger` wrapper), falls back to `createRedactor({ redactUrls: true })`. Koa always passes `sanitizeQuery = true`, so URL credentials and sensitive query parameters (`token`, `access_token`, `api_key`, `password`, `secret`, `stream_key`, etc.) are replaced with the redactor's replacement string (`"[REDACTED]"` by default). |

---

## Examples

### 1. Quick Start with Koa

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

// Register early so every route and downstream middleware inherits correlationId
app.use(createKoaLoggerMiddleware());

app.use(async (ctx) => {
    ctx.status = 200;
    ctx.body = { ok: true, serverTime: Temporal.Now.instant().toString() };
});

app.listen(3000);
```

### 2. Custom Options: Strict UUID Validation, Health-Check Skipping, and Dedicated Store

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
        correlationHeader: "X-Request-Id", // normalized internally to "x-request-id"
        validateUuid: true, // non-UUID headers are replaced with randomUUID()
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
    httpLogger.info("Issued invoice", {
        billingDate: Temporal.Now.plainDateISO().toString(),
        correlationId: active?.correlationId,
    });
    ctx.status = 201;
    ctx.body = { created: true };
});
```

### 3. Error Handling & Outer Error Boundary Composition

Place an error-formatting middleware **outside** `createKoaLoggerMiddleware` if you want the outer boundary to turn exceptions into JSON responses while still letting `createKoaLoggerMiddleware` log the unhandled error with sanitized path and elapsed duration.

```ts
import Koa from "koa";
import { logger } from "@co-company/logger";
import { createKoaLoggerMiddleware } from "@co-company/logger/koa";

const app = new Koa();

// Outer middleware converts rethrown errors into HTTP JSON responses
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

// Logs unhandled errors (even if skip matches!) and rethrows them upstream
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

### 4. Testing Without Runtime Koa (Structural Mock + `MemoryTransport`)

Because `KoaContextLike` is purely structural, you can unit-test middleware behavior directly with `MemoryTransport` and zero Koa runtime setup.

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

// Malicious CRLF header was replaced with a safe UUID
assert.notEqual(responseHeaders["x-correlation-id"], "bad\r\nid\nforged");
assert.equal(memory.records.length, 1);
assert.ok(memory.records[0]?.message.includes("token=[REDACTED]"));
assert.ok(!memory.records[0]?.message.includes("top-secret-token"));
```
