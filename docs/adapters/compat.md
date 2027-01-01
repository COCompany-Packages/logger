> **Language:** **English** | [Español](./compat.es.md) · [Package README](../../README.md)

# Compatibility Adapters

```ts
import {
    createLegacyMediaLogger,
    createPinoCompatLogger,
    type LegacyMediaLogger,
    type PinoCompatLogger,
} from "@co-company/logger/adapters/compat";
```

## Overview

The compatibility adapters subpath exposes lightweight, zero-overhead wrapper factories that adapt a `@co-company/logger` `Logger` instance to two legacy calling contracts used during progressive migrations:

1. **`LegacyMediaLogger`** (`createLegacyMediaLogger`) — matches the Media Server's 4-level `Logger` contract (`debug`, `info`, `warn`, `error`) accepting `(message, context?)`.
2. **`PinoCompatLogger`** (`createPinoCompatLogger`) — matches Pino's 6-level object-first calling convention (`logger.info("msg")`, `logger.info({ field: 1 }, "msg")`, `logger.error({ err }, "msg")`, and `logger.child({ module: "..." })`) while preserving `AsyncLocalStorage` context propagation through child loggers.

Both adapters delegate every call straight to the underlying `Logger`, so redaction, `Temporal` timestamps, serialization, interceptors, transports, and ambient `LogContextStore` fields remain fully active.

### When to use it

- You are migrating a Media Server codebase incrementally and want existing modules expecting `{ debug, info, warn, error }` to keep working unchanged.
- You are migrating an API service written for Pino (`(obj, msg)` or `(msg)` argument order) and want to preserve call sites—and keep `AsyncLocalStorage` correlation IDs alive across `.child(...)` calls—without a big-bang rewrite.
- You want to restrict what legacy modules can call (for example, omitting `setLevel`, `silence`, `setTransports`, `flush`, or `close`).

---

## API Reference

### Exported Symbols (`@co-company/logger/adapters/compat`)

| Symbol | Kind | Summary |
| :--- | :--- | :--- |
| `LegacyMediaLogger` | `interface` | 4-level Media Server logger contract (`debug`, `info`, `warn`, `error`). |
| `createLegacyMediaLogger` | `function` | Wraps a `Logger` as a `LegacyMediaLogger`. |
| `PinoCompatLogger` | `interface` | 6-level Pino-style logger contract with recursive `.child(bindings)`. |
| `createPinoCompatLogger` | `function` | Wraps a `Logger` as a `PinoCompatLogger`. |

---

### `LegacyMediaLogger`

Compatibility interface matching the Media Server's existing `Logger` contract (`debug`, `info`, `warn`, `error`) for zero-friction progressive adoption.

| Method | Signature | Description |
| :--- | :--- | :--- |
| `debug` | `(message: string, context?: Record<string, unknown>) => void` | Forwards directly to `logger.debug(message, context)`. |
| `info` | `(message: string, context?: Record<string, unknown>) => void` | Forwards directly to `logger.info(message, context)`. |
| `warn` | `(message: string, context?: Record<string, unknown>) => void` | Forwards directly to `logger.warn(message, context)`. |
| `error` | `(message: string, context?: Record<string, unknown>) => void` | Forwards directly to `logger.error(message, context)`. |

> Note: `trace`, `fatal`, `child`, lifecycle methods (`flush`, `close`), and mutation methods (`setLevel`, `silence`, `setTransports`, `use`) are intentionally omitted from `LegacyMediaLogger`.

---

### `createLegacyMediaLogger(logger)`

```ts
export function createLegacyMediaLogger(logger: Logger): LegacyMediaLogger;
```

#### Parameters

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `logger` | `Logger` | Underlying `@co-company/logger` instance (including child loggers or the global `logger` proxy). |

#### Return Value

Returns a `LegacyMediaLogger` object that forwards each of `debug`, `info`, `warn`, and `error` to the corresponding method on `logger`.

#### Thrown Errors

None thrown directly by the wrapper.

---

### `PinoCompatLogger`

Compatibility interface matching Pino calling conventions:
- `logger.info("message")`
- `logger.info({ field: 1 }, "message")`
- `logger.error({ err }, "message")`
- `logger.child({ module: "..." })` (preserving `AsyncLocalStorage` context)

| Method | Signature | Description |
| :--- | :--- | :--- |
| `trace` | `(objOrMsg: LogMeta \| string, msg?: string) => void` | Logs at `"trace"` level using Pino argument order. |
| `debug` | `(objOrMsg: LogMeta \| string, msg?: string) => void` | Logs at `"debug"` level using Pino argument order. |
| `info` | `(objOrMsg: LogMeta \| string, msg?: string) => void` | Logs at `"info"` level using Pino argument order. |
| `warn` | `(objOrMsg: LogMeta \| string, msg?: string) => void` | Logs at `"warn"` level using Pino argument order. |
| `error` | `(objOrMsg: LogMeta \| string, msg?: string) => void` | Logs at `"error"` level using Pino argument order. |
| `fatal` | `(objOrMsg: LogMeta \| string, msg?: string) => void` | Logs at `"fatal"` level using Pino argument order. |
| `child` | `(bindings: LogMeta) => PinoCompatLogger` | Calls `logger.child(bindings)` and wraps the result in a new `PinoCompatLogger`. |

---

### `createPinoCompatLogger(logger)`

```ts
export function createPinoCompatLogger(logger: Logger): PinoCompatLogger;
```

#### Parameters

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `logger` | `Logger` | Underlying `@co-company/logger` instance (including child loggers or the global `logger` proxy). |

#### Return Value

Returns a `PinoCompatLogger` whose level methods dispatch as follows:
- If `typeof objOrMsg === "string"`, calls `logger[level](objOrMsg)` (note: any second `msg` argument is ignored in this branch).
- Otherwise calls `logger[level](objOrMsg, msg ?? "")` (defaults omitted `msg` to `""`).
- `child(bindings)` returns `createPinoCompatLogger(logger.child(bindings))`.

#### Thrown Errors

None thrown directly by the wrapper.

---

## Examples

### 1. Quick Start: Wrapping the Global Logger for Both Contracts

```ts
import { configureLogger, logger } from "@co-company/logger";
import {
    createLegacyMediaLogger,
    createPinoCompatLogger,
} from "@co-company/logger/adapters/compat";

configureLogger({
    service: "platform",
    level: "debug",
    format: "json",
});

// Media Server contract: (message, context?)
const mediaLog = createLegacyMediaLogger(logger.child({ module: "ingest" }));
mediaLog.info("RTMP publisher connected", {
    mount: "/live/ch1",
    connectedAt: Temporal.Now.instant().toString(),
});

// Pino contract: (msg) or (obj, msg)
const pinoLog = createPinoCompatLogger(logger.child({ module: "api" }));
pinoLog.info("API booted");
pinoLog.info({ port: 3000, startedOn: Temporal.Now.plainDateISO().toString() }, "Listening");
```

### 2. Automatic Secret Redaction Through `LegacyMediaLogger`

Because `createLegacyMediaLogger` delegates directly to `Logger`, built-in redaction rules still protect secrets passed by legacy modules.

```ts
import { createLogger, MemoryTransport } from "@co-company/logger";
import { createLegacyMediaLogger, type LegacyMediaLogger } from "@co-company/logger/adapters/compat";

function authenticateStream(log: LegacyMediaLogger, mount: string, pass: string): void {
    // Legacy call site expects (message, context?)
    log.warn("Audio stream_auth rejected", {
        mount,
        pass, // automatically redacted to "[REDACTED]"
        rejectedAt: Temporal.Now.zonedDateTimeISO("UTC").toString(),
    });
}

const memory = new MemoryTransport();
const core = createLogger({
    level: "debug",
    service: "media-server",
    format: "json",
    transports: [memory],
});

authenticateStream(createLegacyMediaLogger(core), "/live/ch1", "s3cr3t-password");
```

### 3. Pino-Style Error Logging & Child Loggers with `AsyncLocalStorage`

Child loggers returned by `pinoCompat.child(...)` stay Pino-compatible while automatically inheriting active `AsyncLocalStorage` context fields such as `correlationId`.

```ts
import { createLogger, MemoryTransport, runWithLogContext } from "@co-company/logger";
import { createPinoCompatLogger, type PinoCompatLogger } from "@co-company/logger/adapters/compat";

async function processJob(log: PinoCompatLogger, jobId: string): Promise<void> {
    const jobLog = log.child({ module: "worker" });
    jobLog.info({ jobId, startedAt: Temporal.Now.instant().toString() }, "Processing job");

    try {
        throw new Error("Transcode exited with code 1");
    } catch (err) {
        // CoLogger extracts `err` into top-level `record.error` and removes it from `context`
        jobLog.error({ err, jobId }, "Job failed");
    }
}

const memory = new MemoryTransport();
const core = createLogger({
    level: "debug",
    service: "media-api",
    format: "json",
    transports: [memory],
});

const pinoCompat = createPinoCompatLogger(core);

await runWithLogContext({ correlationId: "33333333-3333-3333-3333-333333333333" }, async () => {
    await processJob(pinoCompat, "job-42");
});
```

### 4. Cross-File Progressive Migration Pattern

Export pre-wrapped adapters from a single module so legacy files require only an import change.

```ts
// src/logging.ts
import { logger } from "@co-company/logger";
import {
    createLegacyMediaLogger,
    createPinoCompatLogger,
} from "@co-company/logger/adapters/compat";

export const legacyMediaLogger = createLegacyMediaLogger(logger);
export const pinoLogger = createPinoCompatLogger(logger);
```

```ts
// src/legacy-handler.ts
import { pinoLogger } from "./logging.js";

const handlerLog = pinoLogger.child({ module: "billing-webhook" });

export function handleWebhook(eventId: string): void {
    handlerLog.info(
        { eventId, receivedAt: Temporal.Now.instant().toString() },
        "Webhook accepted",
    );
}
```
