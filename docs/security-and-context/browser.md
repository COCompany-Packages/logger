> **Language:** **English** | [Español](./browser.es.md) · [Package README](../../README.md)

# Browser Logger

```ts
import {
    browserLogger,
    configureBrowserLogger,
    configureDefaultBrowserLogger,
    createBrowserLogger,
    getBrowserLogger,
    getDefaultBrowserLogger,
    isBrowserLoggerConfigured,
    logger,
    resetBrowserLogger,
    resetDefaultBrowserLogger,
    silenceBrowserLogger,
    silenceDefaultBrowserLogger,
    BrowserConsoleTransport,
    CallbackTransport,
    CoLogger,
    createJsonFormatter,
    createLogInterceptor,
    createPrettyFormatter,
    createRedactor,
    matchesLogInterceptor,
    MemoryTransport,
    type BrowserConsoleSink,
    type BrowserConsoleTransportOptions,
    type BrowserLoggerConfig,
    type CallbackTransportOptions,
    type CustomLogInterceptorOptions,
    type LogEnvironment,
    type LogFormatter,
    type Logger,
    type LoggerConfig,
    type LogInterceptor,
    type LogInterceptorDisposer,
    type LogInterceptorMatcher,
    type LogLevel,
    type LogLevelWithSilent,
    type LogMeta,
    type LogOutputFormat,
    type LogRecord,
    type LogTransport,
    type MemoryLogEntry,
    type MemoryTransportOptions,
} from "@co-company/logger/browser";
```

## Overview

`@co-company/logger/browser` is the zero-Node-dependency entrypoint for browsers, Web Workers, edge runtimes, SSR environments, and Angular >= 22 applications. It provides structured logging with automatic redaction, TC39 `Temporal` timestamps, interceptors, external level/silence control, and browser-safe transports.

Use it when you need:

- Structured, redacted logging in client-side applications without pulling in `node:async_hooks`, `node:fs`, or `process`.
- A stable singleton proxy (`browserLogger` / `logger`) so libraries or components can create `.child(...)` loggers at module top-level before application bootstrap calls `configureBrowserLogger(...)`.
- SSR and zoneless-friendly logging (no Node-only globals, no zone patching, optional custom `contextStore`).
- Pluggable transports (`BrowserConsoleTransport`, `CallbackTransport`, `MemoryTransport`) for DevTools output, remote telemetry collectors, or unit test assertions.

> **Angular >= 22 note:** This entrypoint has zero Node.js dependencies and works safely during Angular SSR, hydration, and zoneless change detection. For Angular dependency injection helpers, see the `@co-company/logger/angular` subpath.

---

## API Reference

### Primary Functions & Singletons

| Symbol | Kind | Signature / Type | Description |
| --- | --- | --- | --- |
| `createBrowserLogger` | `function` | `(config?: BrowserLoggerConfig) => Logger` | Creates an isolated browser-safe `Logger` instance with redaction, `Temporal` clock, formatters, and transports. |
| `getDefaultBrowserLogger` | `function` | `() => Logger` | Returns the shared browser logger singleton. Lazily creates one with `{ level: "warn" }` if not yet initialized. |
| `configureDefaultBrowserLogger` | `function` | `(config: BrowserLoggerConfig \| Logger) => Logger` | Configures or replaces the shared browser logger singleton and sets the configured flag to `true`. Checks `typeof (config as Logger).info === "function"` to accept either an existing `Logger` instance or a `BrowserLoggerConfig`. |
| `isBrowserLoggerConfigured` | `function` | `() => boolean` | Returns `true` if `configureBrowserLogger(...)` / `configureDefaultBrowserLogger(...)` has been called since startup or the last reset. |
| `resetDefaultBrowserLogger` | `function` | `() => void` | Clears the cached shared browser logger singleton and resets the configured flag to `false` (useful in tests). |
| `silenceDefaultBrowserLogger` | `function` | `() => void` | Calls `.silence()` on the active shared browser logger immediately (sets level to `"silent"`). |
| `configureBrowserLogger` | `const` | Alias of `configureDefaultBrowserLogger` | Shorter alias. |
| `getBrowserLogger` | `const` | Alias of `getDefaultBrowserLogger` | Shorter alias. |
| `resetBrowserLogger` | `const` | Alias of `resetDefaultBrowserLogger` | Shorter alias. |
| `silenceBrowserLogger` | `const` | Alias of `silenceDefaultBrowserLogger` | Shorter alias. |
| `browserLogger` | `const` | `Logger` | Stable global proxy facade delegating dynamically to `getDefaultBrowserLogger()`. Module-top-level `.child(...)` proxies automatically pick up subsequent `configureBrowserLogger(...)` calls. |
| `logger` | `const` | `Logger` | Alias of `browserLogger` on `@co-company/logger/browser`. |

**Thrown errors:** None of the browser factory or singleton functions intentionally throw. Errors thrown inside interceptors or transport `write`, `flush`, or `close` methods are caught and forwarded to `onTransportError(error, name)` (which defaults to a no-op `() => undefined`).

### Type: `BrowserLoggerConfig`

```ts
export type BrowserLoggerConfig = Omit<LoggerConfig, "includeHostMetadata"> & {
    readonly sink?: BrowserConsoleSink;
    readonly passStructuredMeta?: boolean;
};
```

`createBrowserLogger` does **not** read `process.env`. All defaults are resolved purely from `config` and `ENVIRONMENT_PRESETS[environment]`:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `environment` | `LogEnvironment` | `"development"` | Selects preset defaults for `level` and `includeStack` (`development`: `"debug"` / `true`; `test`: `"silent"` / `true`; `staging`: `"info"` / `"errors-only"`; `production`: `"info"` / `"errors-only"`). |
| `level` | `LogLevelWithSilent` | `ENVIRONMENT_PRESETS[environment].level` | Minimum emitted level (`"trace" \| "debug" \| "info" \| "warn" \| "error" \| "fatal" \| "silent"`). Note: `getDefaultBrowserLogger()` lazily creates its default instance with `{ level: "warn" }`. |
| `format` | `LogOutputFormat \| LogFormatter` | `"pretty"` | `"pretty"`, `"json"`, or a custom `LogFormatter` object. |
| `jsonPreset` | `JsonSchemaPreset` | `"standard"` | JSON output schema (`"standard" \| "gcp" \| "otel"`). |
| `project` | `string` | `undefined` | Project identifier included in emitted records. |
| `service` | `string` | `undefined` | Service identifier included in emitted records. |
| `module` | `string` | `undefined` | Module identifier included in emitted records. |
| `version` | `string` | `undefined` | Application version included in emitted records. |
| `defaultContext` | `LogMeta` | `undefined` | Static bindings merged into every log emitted by the root logger (and inherited by `.child(...)`). |
| `colors` | `ColorMode` | `false` | Color setting passed to the internal pretty formatter. |
| `timestamp` | `TimestampFormat` | `"iso"` if `format === "json"`, else `"time"` | Timestamp format (`"iso" \| "local" \| "time" \| "epoch" \| "none" \| ((instant: Temporal.Instant) => string)`). Note: custom `LogFormatter` objects default to `"time"`. |
| `transports` | `readonly LogTransport[]` | `[new BrowserConsoleTransport(...)]` | When omitted or empty (`[]`), falls back to a single `BrowserConsoleTransport` configured with `sink` and `passStructuredMeta`. |
| `sink` | `BrowserConsoleSink` | `globalThis.console` | Convenience console sink passed to the default `BrowserConsoleTransport`. Ignored when custom `transports` are supplied. |
| `passStructuredMeta` | `boolean` | `false` | Convenience flag passed to the default `BrowserConsoleTransport` to pass `record.context` and `record.error` as secondary DevTools arguments. Ignored when custom `transports` are supplied. |
| `interceptors` | `readonly LogInterceptor[]` | `[]` | Initial interceptors executed before formatting/dispatch. |
| `redaction` | `RedactionOptions` | `{}` (all enabled except `redactPiiEmails`) | Redaction options passed to `createRedactor(...)`. |
| `serialization` | `SerializationOptions` | `{ maxDepth: 6, maxArrayLength: 50, maxStringLength: 4096, maxErrorCauseDepth: 4, includeStack: preset.includeStack }` | Object/error serialization bounds. |
| `contextStore` | `ContextStoreReader \| false` | `undefined` | Optional ambient context store reader; passing `false` explicitly disables it. |
| `clock` | `() => Temporal.Instant` | `() => Temporal.Now.instant()` | Clock function supplying TC39 `Temporal.Instant` timestamps. |
| `onTransportError` | `(error: unknown, transportName: string) => void` | `() => undefined` | Error hook invoked when an interceptor or transport throws/rejects. |

> **Host metadata:** `includeHostMetadata` is omitted from `BrowserLoggerConfig` and forced to `false` (`pid` and `hostname` are always `undefined`).

### Re-exported Runtime Symbols

| Symbol | Kind | Options / Defaults | Description |
| --- | --- | --- | --- |
| `BrowserConsoleTransport` | `class` | `name = "browser-console"`, `minLevel?`, `format?`, `passStructuredMeta = false`, `sink = globalThis.console` | DevTools console transport routing `trace`/`debug` → `sink.debug ?? sink.log`, `info` → `sink.info ?? sink.log`, `warn` → `sink.warn ?? sink.log`, `error`/`fatal` → `sink.error ?? sink.log`. |
| `CallbackTransport` | `class` | `name = "callback"`, `onLog` (required), `minLevel?`, `format?`, `onFlush?`, `onClose?` | Adapter forwarding `(record, formatted)` to an arbitrary callback (HTTP collectors, Sentry, Datadog, Loki, OpenTelemetry, etc.). |
| `MemoryTransport` | `class` | `name = "memory"`, `minLevel?`, `format?`, `maxEntries = 1000` (floored, clamped `>= 0`; non-finite falls back to `1000`) | Ring-buffer transport exposing shallow-copy getters `entries`, `records`, `lines`, and `clear()`. |
| `CoLogger` | `class` | `new CoLogger(runtime, options?)` | Core runtime-agnostic `Logger` implementation shared by Node.js and browser entrypoints. |
| `createJsonFormatter` | `function` | `options?: { preset?: "standard" \| "gcp" \| "otel"; space?: number }` (`preset` default `"standard"`) | Builds a JSON `LogFormatter` backed by `safeJsonStringify`. |
| `createPrettyFormatter` | `function` | `options?: { colors?: ColorMode; shortIds?: boolean; showService?: boolean; showTimestamp?: boolean }` (`shortIds`, `showService`, `showTimestamp` default `true`) | Builds a human-readable `LogFormatter`. |
| `createRedactor` | `function` | `options?: RedactionOptions` | Creates a `Redactor` instance (see [Security & Redaction](./security.md)). |
| `createLogInterceptor` | `function` | `(onLog, options?: { name?: string; match?: LogInterceptorMatcher }) => LogInterceptor` | Helper factory to construct a `LogInterceptor`. Return a new `LogRecord` to transform, `false` to drop, or `void`/`undefined` to keep unchanged. |
| `matchesLogInterceptor` | `function` | `(interceptor: LogInterceptor, record: LogRecord) => boolean` | Evaluates whether an interceptor's `match` rule applies to a `LogRecord`. |

### Re-exported Types

| Type | Kind | Key Shape / Members |
| --- | --- | --- |
| `BrowserConsoleSink` | `interface` | Optional methods: `debug`, `info`, `warn`, `error`, `log` (all `(...args: unknown[]) => void`). |
| `BrowserConsoleTransportOptions` | `interface` | `name?`, `minLevel?`, `format?`, `passStructuredMeta?`, `sink?`. |
| `CallbackTransportOptions` | `interface` | `name?`, `minLevel?`, `format?`, `onLog` (required), `onFlush?`, `onClose?`. |
| `MemoryLogEntry` | `interface` | `{ readonly record: LogRecord; readonly formatted: string }`. |
| `MemoryTransportOptions` | `interface` | `name?`, `minLevel?`, `format?`, `maxEntries?`. |
| `CustomLogInterceptorOptions` | `interface` | `{ readonly name?: string; readonly match?: LogInterceptorMatcher }`. |
| `LogEnvironment` | `type` | `"development" \| "test" \| "staging" \| "production"`. |
| `LogLevel` | `type` | `"trace" \| "debug" \| "info" \| "warn" \| "error" \| "fatal"`. |
| `LogLevelWithSilent` | `type` | `LogLevel \| "silent"`. |
| `LogOutputFormat` | `type` | `"pretty" \| "json"`. |
| `LogMeta` | `type` | `Record<string, unknown>`. |
| `LogFormatter` | `interface` | `{ format(record: LogRecord): string }`. |
| `LogTransport` | `interface` | `name?`, `minLevel?`, `format?`, `write(record, formatted)`, `flush?()`, `close?()`. |
| `LogInterceptorMatcher` | `type` | `readonly LogLevel[] \| { levels?; modules?; services? } \| ((record: LogRecord) => boolean)`. |
| `LogInterceptorDisposer` | `type` | `() => void`. |
| `LogInterceptor` | `interface` | `name?`, `match?`, `onLog(record): LogRecord \| false \| void`. |
| `LogRecord` | `interface` | `timestamp` (`Temporal.Instant`), `formattedTimestamp`, `level`, `levelValue`, `severity`, `message`, `environment`, plus optional `project`, `service`, `module`, `version`, `pid`, `hostname`, `correlationId`, `requestId`, `traceId`, `spanId`, `tenantId`, `userId`, `context`, `error`. |
| `LoggerConfig` | `interface` | Full logger configuration contract (with `includeHostMetadata`, omitted in `BrowserLoggerConfig`). |
| `Logger` | `interface` | Properties `level`, `service`, `module`, `environment`; control methods `isLevelEnabled`, `setLevel`, `setTransports`, `silence`, `use`, `removeInterceptor`, `getInterceptors`, `child`, `flush`, `close`; logging methods `trace`, `debug`, `info`, `warn`, `error`, `fatal` (each overloaded for `(message, context?)`, `(context, message)`, and `(error, message?)`). |

---

## Examples

### Quick Start: Bootstrap Singleton & Module-Top-Level Child Logger

```ts
// features/cart/cart.logger.ts
import { browserLogger } from "@co-company/logger/browser";

// Safe to create before configureBrowserLogger() runs — proxy resolves dynamically
export const cartLogger = browserLogger.child({ module: "cart" });
```

```ts
// main.ts
import {
    configureBrowserLogger,
    isBrowserLoggerConfigured,
} from "@co-company/logger/browser";
import { cartLogger } from "./features/cart/cart.logger.js";

if (!isBrowserLoggerConfigured()) {
    configureBrowserLogger({
        project: "storefront",
        service: "web-app",
        environment: "development",
        level: "debug",
        passStructuredMeta: true,
        redaction: {
            redactPiiEmails: true,
        },
    });
}

cartLogger.info("Item added to cart", {
    sku: "CO-4012",
    addedAt: Temporal.Now.instant().toString(),
});
```

### Multi-Transport Pipeline: Console + Batched Remote Collector

```ts
import {
    BrowserConsoleTransport,
    CallbackTransport,
    createBrowserLogger,
    createJsonFormatter,
    createLogInterceptor,
    type LogRecord,
} from "@co-company/logger/browser";

const queue: string[] = [];

async function flushToCollector(): Promise<void> {
    if (queue.length === 0) return;
    const batch = queue.splice(0, queue.length);
    await fetch("/api/client-logs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            sentAt: Temporal.Now.instant().toString(),
            entries: batch.map((line) => JSON.parse(line)),
        }),
    });
}

const dropVerboseHealth = createLogInterceptor(
    (record: LogRecord) => {
        if (record.message.includes("/health")) {
            return false;
        }
        return {
            ...record,
            context: {
                ...(record.context ?? {}),
                clientZone: Temporal.Now.timeZoneId(),
            },
        };
    },
    { name: "enrich-and-filter", match: ["debug", "info", "warn", "error", "fatal"] },
);

const appLogger = createBrowserLogger({
    service: "studio-web",
    environment: "production",
    format: "json",
    jsonPreset: "otel",
    interceptors: [dropVerboseHealth],
    transports: [
        new BrowserConsoleTransport({
            minLevel: "warn",
            format: "pretty",
            passStructuredMeta: true,
        }),
        new CallbackTransport({
            name: "remote-collector",
            minLevel: "info",
            format: createJsonFormatter({ preset: "standard" }),
            onLog: (_record, formatted) => {
                queue.push(formatted);
            },
            onFlush: flushToCollector,
        }),
    ],
    onTransportError: (error, transportName) => {
        console.error(`[logger:${transportName}]`, error);
    },
});

appLogger.error(new Error("WebSocket disconnected"), "Realtime stream interrupted");
await appLogger.flush();
```

### Unit Testing with `MemoryTransport`, Custom Sink & Singleton Reset

```ts
import {
    configureBrowserLogger,
    createBrowserLogger,
    getBrowserLogger,
    MemoryTransport,
    resetBrowserLogger,
    silenceBrowserLogger,
    type BrowserConsoleSink,
} from "@co-company/logger/browser";

// Deterministic Temporal clock for repeatable assertions
const fixedInstant = Temporal.Instant.from("2026-12-31T18:00:00Z");
const memory = new MemoryTransport({ maxEntries: 50, format: "json" });
const capturedWarnings: unknown[][] = [];

const testSink: BrowserConsoleSink = {
    warn: (...args) => capturedWarnings.push(args),
};

// Isolated instance with custom sink
const customLogger = createBrowserLogger({
    level: "warn",
    sink: testSink,
    clock: () => fixedInstant,
});
customLogger.warn("Low quota remaining", { remaining: 5 });

// Singleton lifecycle in tests
configureBrowserLogger({
    level: "debug",
    transports: [memory],
    clock: () => fixedInstant,
});
getBrowserLogger().info("Session restored", {
    date: Temporal.PlainDate.from("2026-12-31").toString(),
});

console.log(memory.records.length); // 1
console.log(memory.lines[0]); // JSON string with timestamp "2026-12-31T18:00:00Z"

silenceBrowserLogger();
getBrowserLogger().error("Suppressed after silence");
console.log(memory.records.length); // still 1

memory.clear();
resetBrowserLogger();
```

### SSR & Zoneless Usage Pattern

```ts
import { createBrowserLogger, MemoryTransport } from "@co-company/logger/browser";

// Safe during both server-side rendering and client hydration:
// - Zero node:* imports
// - Does not depend on window, document, or Zone.js
// - Disables AsyncLocalStorage explicitly with contextStore: false (or pass a custom ContextStoreReader)
export function createComponentLogger(component: string, isBrowser: boolean) {
    const buffer = isBrowser ? undefined : new MemoryTransport({ maxEntries: 200 });

    return createBrowserLogger({
        service: "portal-ui",
        module: component,
        environment: isBrowser ? "production" : "staging",
        contextStore: false,
        ...(buffer ? { transports: [buffer] } : {}),
        clock: () => Temporal.Now.instant(),
    });
}
```

---

## See Also

- [Security & Redaction](./security.md) — Key lists, regex patterns, URL scrubbing, and `customRedactor`.
- [Context Propagation](./context.md) — Node.js `AsyncLocalStorage` context store (use on server/SSR Node runtimes).
