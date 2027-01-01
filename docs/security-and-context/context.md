> **Language:** **English** | [Español](./context.es.md) · [Package README](../../README.md)

# Execution Context Store

```ts
import {
    defaultLogContext,
    getLogContext,
    LogContextStore,
    runWithLogContext,
    updateLogContext,
} from "@co-company/logger/context";
```

## Overview

The `@co-company/logger/context` subpath provides an `AsyncLocalStorage`-backed execution context store (via `node:async_hooks`) for automatically propagating correlation, tracing, tenant, user, and custom fields across asynchronous boundaries such as HTTP requests, background workers, queue consumers, and event handlers.

Use it when you want:

- Automatic propagation of `correlationId`, `requestId`, `traceId`, `spanId`, `tenantId`, `userId`, `sessionId`, and custom metadata without threading a logger or context object through every function signature.
- Isolated nested scopes (for example, a queue batch spawning per-message child contexts that override only `messageId` or `tenantId`).
- Safe in-place enrichment once authentication or routing middleware resolves `userId` or `tenantId` mid-request.

> **Runtime note:** Because `LogContextStore` imports `AsyncLocalStorage` from `node:async_hooks`, this subpath is intended for **Node.js** runtimes (and server-side rendering in Node.js). For browser or Web Worker environments, use [`@co-company/logger/browser`](./browser.md) and pass a custom `ContextStoreReader` if needed (or set `contextStore: false`).

---

## API Reference

### Exported Symbols

| Symbol | Kind | Summary |
| --- | --- | --- |
| `LogContextStore` | `class` | `AsyncLocalStorage`-backed implementation of `ContextStoreReader`. |
| `defaultLogContext` | `const` | Shared singleton instance of `LogContextStore` (`new LogContextStore()`). |
| `runWithLogContext` | `function` | Convenience wrapper around `defaultLogContext.run(context, callback)`. |
| `getLogContext` | `function` | Convenience wrapper around `defaultLogContext.get()`. |
| `updateLogContext` | `function` | Convenience wrapper around `defaultLogContext.set(patch)`. |

> **Related types:** `LogContext` and `ContextStoreReader` are defined in the core package types (`@co-company/logger`) and documented below for completeness.

### Class: `LogContextStore`

Implements `ContextStoreReader`. Internally holds a private `new AsyncLocalStorage<Record<string, unknown>>()`.

#### Constructor

```ts
new LogContextStore()
```

Takes no parameters. Use a dedicated instance when you need completely isolated context namespaces (for example, in unit tests or multi-pipeline workers).

#### Methods

| Method | Signature | Return | Description |
| --- | --- | --- | --- |
| `run` | `run<T>(context: LogContext, callback: () => T): T` | `T` | Executes `callback` inside a new async context merging the active parent context (if any) with `context` (`{ ...parent, ...context }`). Values in `context` override parent keys. Returns whatever `callback` returns (including Promises). |
| `get` | `get(): LogContext \| undefined` | `LogContext \| undefined` | Returns a shallow copy (`{ ...store } as LogContext`) of the active context, or `undefined` if called outside any `run(...)` scope. |
| `set` | `set(patch: LogContext): boolean` | `boolean` | Mutates the active context store **in-place** for every entry in `patch` whose value is `!== undefined`. Returns `true` if an active context exists, or `false` if called outside any `run(...)` scope. |

**Thrown errors:** None of the `LogContextStore` methods throw on their own. Any exception or rejection raised by `callback` inside `run(...)` propagates unmodified.

### Singleton & Helper Functions

| Export | Signature | Delegates To |
| --- | --- | --- |
| `defaultLogContext` | `const defaultLogContext: LogContextStore` | Shared singleton instance (`new LogContextStore()`). |
| `runWithLogContext` | `function runWithLogContext<T>(context: LogContext, callback: () => T): T` | `defaultLogContext.run(context, callback)` |
| `getLogContext` | `function getLogContext(): LogContext \| undefined` | `defaultLogContext.get()` |
| `updateLogContext` | `function updateLogContext(patch: LogContext): boolean` | `defaultLogContext.set(patch)` |

### Related Types (`@co-company/logger`)

#### `LogContext`

| Property | Type | Description |
| --- | --- | --- |
| `correlationId` | `string \| undefined` | End-to-end correlation identifier (promoted to top-level `LogRecord.correlationId`). |
| `requestId` | `string \| undefined` | Per-request identifier (promoted to top-level `LogRecord.requestId`). |
| `traceId` | `string \| undefined` | Distributed tracing trace ID (promoted to top-level `LogRecord.traceId`). |
| `spanId` | `string \| undefined` | Distributed tracing span ID (promoted to top-level `LogRecord.spanId`). |
| `tenantId` | `string \| undefined` | Multi-tenant identifier (promoted to top-level `LogRecord.tenantId`). |
| `userId` | `string \| undefined` | Authenticated user identifier (promoted to top-level `LogRecord.userId`). |
| `sessionId` | `string \| undefined` | Session identifier (kept inside `LogRecord.context`). |
| `[key: string]` | `unknown` | Any additional custom ambient fields (merged into `LogRecord.context`). |

#### `ContextStoreReader`

| Member | Signature | Description |
| --- | --- | --- |
| `get` | `get(): LogContext \| undefined` | Minimal read contract required by `LoggerConfig.contextStore`. |

---

## Behavioral Details

- **Merge precedence with `CoLogger`:** When emitting a log record, fields are merged in order `{ ...bindings, ...ambientContext, ...meta }`. Explicit per-call metadata overrides ambient context, which overrides static child/default logger bindings.
- **Immutability on read:** `get()` returns a shallow copy of the internal store object (`{ ...store }`). Reassigning properties on the returned object will not update the active scope; call `set(...)` or `updateLogContext(...)` instead.
- **Ignoring `undefined` patches:** `set(patch)` only writes entries where `value !== undefined`. Existing keys cannot be cleared by passing `{ userId: undefined }`.
- **Nested scope isolation:** Because `run(...)` allocates a fresh merged object (`{ ...parent, ...context }`), calling `updateLogContext(...)` inside a nested `run(...)` mutates only the inner scope and leaves the outer parent scope unchanged.
- **Async boundary safety:** Returning a `Promise` from `run(..., async () => { ... })` preserves the context across `await`, timers, and I/O callbacks executed within that async chain.

---

## Examples

### Quick Start with `runWithLogContext` and `updateLogContext`

```ts
import {
    getLogContext,
    runWithLogContext,
    updateLogContext,
} from "@co-company/logger/context";

async function authenticateAndProcess(): Promise<void> {
    const requestStartedAt = Temporal.Now.instant().toString();

    await runWithLogContext(
        {
            correlationId: "corr-7f9a21",
            requestId: "req-1042",
            startedAt: requestStartedAt,
        },
        async () => {
            // Simulate async auth lookup
            await Promise.resolve();

            // Enrich the active request scope in-place after authentication
            const updated = updateLogContext({
                tenantId: "tenant-acme",
                userId: "user-88",
                // Ignored because value is undefined
                requestId: undefined,
            });

            const current = getLogContext();
            // updated === true
            // current === {
            //   correlationId: "corr-7f9a21",
            //   requestId: "req-1042",
            //   startedAt: "2026-12-31T18:14:07Z",
            //   tenantId: "tenant-acme",
            //   userId: "user-88",
            // }
            console.log({ updated, current });
        },
    );

    // Outside any run() scope, getLogContext() returns undefined and updateLogContext() returns false
    console.log(getLogContext()); // undefined
    console.log(updateLogContext({ userId: "late" })); // false
}

void authenticateAndProcess();
```

### Nested Scopes for Batch / Queue Workers

```ts
import { getLogContext, runWithLogContext, updateLogContext } from "@co-company/logger/context";

interface QueueMessage {
    readonly id: string;
    readonly tenantId: string;
    readonly payloadDate: Temporal.PlainDate;
}

async function processBatch(batchId: string, messages: readonly QueueMessage[]): Promise<void> {
    await runWithLogContext({ correlationId: batchId, jobType: "billing-sync" }, async () => {
        for (const msg of messages) {
            // Each message gets its own isolated shallow copy inheriting correlationId & jobType
            await runWithLogContext(
                {
                    requestId: msg.id,
                    tenantId: msg.tenantId,
                    billingDate: msg.payloadDate.toString(),
                },
                async () => {
                    updateLogContext({ attempt: 1 });
                    await Promise.resolve();
                    console.log("Inner scope:", getLogContext());
                },
            );
        }

        // Outer batch scope is unaffected by inner message overrides or updateLogContext calls
        console.log("Outer scope:", getLogContext());
        // { correlationId: batchId, jobType: "billing-sync" }
    });
}

void processBatch("batch-2026-12", [
    { id: "msg-1", tenantId: "t-alpha", payloadDate: Temporal.PlainDate.from("2026-12-31") },
    { id: "msg-2", tenantId: "t-beta", payloadDate: Temporal.PlainDate.from("2026-12-31") },
]);
```

### Isolated `LogContextStore` Instance & Cross-File Logger Integration

```ts
// telemetry/context.ts
import { LogContextStore } from "@co-company/logger/context";

export const workerContext = new LogContextStore();
```

```ts
// worker.ts
import { createBrowserLogger } from "@co-company/logger/browser";
import { workerContext } from "./telemetry/context.js";

// Any LoggerConfig accepts a ContextStoreReader (such as defaultLogContext or a custom store)
const workerLogger = createBrowserLogger({
    service: "invoice-worker",
    environment: "production",
    contextStore: workerContext,
});

export async function runInvoiceJob(jobId: string): Promise<void> {
    const triggeredAt = Temporal.Now.zonedDateTimeISO("UTC").toString();

    await workerContext.run(
        { correlationId: jobId, triggeredAt, stage: "pdf-render" },
        async () => {
            workerLogger.info("Starting invoice render");
            workerContext.set({ stage: "email-dispatch" });
            workerLogger.info("Dispatching invoice email");
        },
    );
}
```

### Handling Errors Inside `runWithLogContext`

```ts
import { defaultLogContext } from "@co-company/logger/context";

async function executeWithErrorSafety(): Promise<void> {
    try {
        await defaultLogContext.run(
            { requestId: "req-err-9", recordedAt: Temporal.Now.instant().toString() },
            async () => {
                // Context is active while executing async work
                const snapshot = defaultLogContext.get();
                throw new Error(`Payment gateway timeout for ${String(snapshot?.requestId)}`);
            },
        );
    } catch (error) {
        // Original error propagates cleanly, and context does not leak after exit
        console.error("Caught:", error);
        console.log("Active context after catch:", defaultLogContext.get()); // undefined
    }
}

void executeWithErrorSafety();
```

---

## See Also

- [Security & Redaction](./security.md) — Secret scrubbing and control-character sanitization.
- [Browser Logger](./browser.md) — Zero-Node-dependency browser entrypoint (note: pass `contextStore` explicitly or disable it with `contextStore: false`).
