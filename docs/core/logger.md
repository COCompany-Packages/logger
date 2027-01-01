> **Language:** **English** | [Español](./logger.es.md) · [Package README](../../README.md)

# Core Logger, Proxy Facade & Types

```ts
import {
    CoLogger,
    configureDefaultLogger,
    configureLogger,
    createLogger,
    createLogInterceptor,
    getDefaultLogger,
    getLogger,
    isLoggerConfigured,
    logger,
    matchesLogInterceptor,
    resetDefaultLogger,
    resetLogger,
    silenceDefaultLogger,
    silenceLogger,
    type ColorMode,
    type ContextStoreReader,
    type CustomLogInterceptorOptions,
    type JsonSchemaPreset,
    type LogContext,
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
    type RedactionOptions,
    type SerializationOptions,
    type SerializedError,
    type TimestampFormat,
} from '@co-company/logger';
```

## Overview

The core logger subsystem provides a runtime-agnostic, structured, `Temporal`-native logging implementation (`CoLogger`), a Node.js factory (`createLogger`), a process-wide singleton manager (`configureLogger` / `getLogger` / `resetLogger` / `silenceLogger`), a dynamic global proxy (`logger`), and composable log interceptors (`createLogInterceptor` / `matchesLogInterceptor`).

It also defines the shared TypeScript contracts in `src/types.ts` used across all formatters, transports, context stores, security redactors, browser entrypoints, and framework adapters.

> **Barrel re-exports (`src/index.ts`):** In addition to the symbols documented on this page, the root `@co-company/logger` entrypoint re-exports utilities from sibling modules:
> - **Levels, Time & Environment:** [Levels, Time & Environment Config](./levels-and-time.md) (`LOG_LEVELS`, `LEVEL_VALUES`, `LEVEL_SEVERITY`, `OTEL_SEVERITY_NUMBERS`, `parseLogLevel`, `isValidLogLevel`, `shouldLog`, `formatIsoTimestamp`, `formatLocalDateTime`, `formatLocalTimeOnly`, `formatTimestamp`, `ENVIRONMENT_PRESETS`, `resolveEnvironment`, `resolveConfigFromEnv`)
> - **Formatters & Serialization:** [Formatters & Serialization](./formatters-and-serialization.md) (`createJsonFormatter`, `JsonFormatterOptions`, `createPrettyFormatter`, `resolveColorsEnabled`, `PrettyFormatterOptions`, `resolveSerializationOptions`, `safeJsonStringify`, `serializeError`, `serializeValue`, `ResolvedSerializationOptions`)
> - **Security / Redaction:** `createRedactor`, `DEFAULT_REDACTION_REPLACEMENT`, `DEFAULT_SENSITIVE_KEY_PATTERNS`, `DEFAULT_SENSITIVE_KEYS`, `Redactor` (`src/security/redactor.ts`)
> - **Context Store:** `defaultLogContext`, `getLogContext`, `LogContextStore`, `runWithLogContext`, `updateLogContext` (`src/context/store.ts`)
> - **Transports:** `BrowserConsoleTransport`, `CallbackTransport`, `ConsoleTransport`, `FileTransport`, `MemoryTransport`, `RotatingFileTransport`, `StreamTransport` and their option/entry types (`src/transports/index.ts`)

### When to use each API

| Use case | Recommended API |
| --- | --- |
| Application startup / shared service singleton | Call `configureLogger(config)` once at startup and import `logger` (or `logger.child({ module })`) in modules. |
| Isolated logger instance (multi-tenant worker, CLI tool, library) | Call `createLogger(config)` to create an independent `Logger` instance. |
| Safe module-level logger before bootstrap runs | Use `logger.child({ module: '...' })`. It creates a dynamic proxy that picks up configuration changes after `configureLogger(...)` is called. |
| Filtering, sampling, or enriching records before output | Use `createLogInterceptor(onLog, options)` and register it via `interceptors` config or `logger.use(interceptor)`. |
| Unit test isolation | Call `resetLogger()` or `silenceLogger()` in test setup/teardown hooks. |

### Execution pipeline (`emit`)

When a log method (`trace`, `debug`, `info`, `warn`, `error`, `fatal`) is invoked on `CoLogger`:

1. **Level gate:** Returns immediately if `!this.isLevelEnabled(level)`.
2. **Argument normalization:** Supports `(message, context?)`, `(context, message)`, and `(error, message?)`.
3. **Timestamp & context merge:** Reads `clock()` (`Temporal.Now.instant()` by default) and `contextStore?.get()`, then shallow-merges `{ ...bindings, ...(ambientContext ?? {}), ...(meta ?? {}) }`. Call-site `meta` overrides ambient context, which overrides child/default bindings.
4. **Reserved context extraction:** Extracts and sanitizes `correlationId`, `requestId`, `traceId`, `spanId`, `tenantId`, and `userId` (trimmed non-empty strings) to top-level `LogRecord` fields and strips them from `context`.
5. **Error extraction:** If no direct `Error` was passed, checks `merged.err` first and then `merged.error` (if `instanceof Error`), promotes it to `record.error`, and removes that key from `context`.
6. **Sanitization & serialization:** Sanitizes `message`, serializes the error with `serializeError(...)`, and serializes remaining non-`undefined` metadata with `serializeValue(...)`.
7. **Interceptor chain:** Runs every matching interceptor in registration order. Returning `false` drops the record immediately; returning an object replaces `currentRecord`; returning `void`/`undefined` keeps it unchanged. Exceptions thrown by an interceptor are caught and reported to `onTransportError` using `interceptor.name ?? "unnamed-interceptor"`.
8. **Transport dispatch:** Formats each record at most once per distinct `LogFormatter` instance (via a `Map<LogFormatter, string>` cache), skips transports where `minLevel !== undefined && !shouldLog(currentRecord.level, transport.minLevel)`, and calls `transport.write(currentRecord, formatted)`. Exceptions thrown by a transport are caught and reported to `onTransportError` using `transport.name ?? "unnamed-transport"`.

> **Error handling:** `CoLogger` does not throw from log calls, `flush()`, `close()`, interceptors, or transports. Rejections during `flush()`/`close()` (via `Promise.allSettled`) and synchronous errors in interceptors or transports are forwarded to `onTransportError(error, name)`. The default `onTransportError` in `createLogger` writes to `process.stderr`:
> `[@co-company/logger] Transport "<name>" failed: <message>\n`

---

## API Reference

### Singleton & Factory Functions

| Function / Constant | Signature | Default / Behavior |
| --- | --- | --- |
| `createLogger` | `(config?: LoggerConfig) => Logger` | Default `config = {}`. Resolves environment settings via `resolveConfigFromEnv(config)`, falls back `environment` to `"development"`, `jsonPreset` to `"standard"`, `transports` to `[new ConsoleTransport()]`, `contextStore` to `defaultLogContext` (unless explicitly `false`), `clock` to `() => Temporal.Now.instant()`, `level` to `envPreset.level`, `timestamp` to `envPreset.timestamp`, `includeHostMetadata` to `envPreset.includeHostMetadata`, and `serialization.includeStack` defaults from `envPreset.includeStack`. Populates `pid` from `process.pid` and `hostname` from `os.hostname()`. Returns a `CoLogger` instance. |
| `getDefaultLogger` | `() => Logger` | Returns the process-wide default logger, lazily creating it with `createLogger()` on first access. |
| `configureDefaultLogger` | `(config: LoggerConfig \| Logger) => Logger` | Replaces the process-wide default logger. If `typeof config.info === "function"`, uses `config` directly as a `Logger`; otherwise builds one via `createLogger(config)`. Marks the logger as configured (`isLoggerConfigured() === true`) and returns it. |
| `isLoggerConfigured` | `() => boolean` | Returns `true` after `configureDefaultLogger` / `configureLogger` has been called; `false` initially or after `resetDefaultLogger` / `resetLogger`. |
| `resetDefaultLogger` | `() => void` | Resets the internal default logger instance to `null` and sets configured state back to `false`. |
| `silenceDefaultLogger` | `() => void` | Calls `getDefaultLogger().silence()`, setting the active default logger level to `"silent"`. |
| `configureLogger` | Alias of `configureDefaultLogger` | Symmetrical alias exported from `@co-company/logger`. |
| `getLogger` | Alias of `getDefaultLogger` | Symmetrical alias exported from `@co-company/logger`. |
| `resetLogger` | Alias of `resetDefaultLogger` | Symmetrical alias exported from `@co-company/logger`. |
| `silenceLogger` | Alias of `silenceDefaultLogger` | Symmetrical alias exported from `@co-company/logger`. |
| `logger` | `const logger: Logger` | Stable global proxy created via `createGlobalLoggerProxy(() => getDefaultLogger())`. Every getter, method, and `.child(...)` proxy resolves dynamically against the current global logger. |

### Interceptor Helpers

| Symbol | Kind | Signature | Behavior |
| --- | --- | --- | --- |
| `createLogInterceptor` | Function | `(onLog: (record: LogRecord) => LogRecord \| false \| void, options?: CustomLogInterceptorOptions) => LogInterceptor` | Default `options = {}`. Returns a `LogInterceptor` with optional `name` and `match` fields omitted when `undefined`. |
| `matchesLogInterceptor` | Function | `(interceptor: LogInterceptor, record: LogRecord) => boolean` | Returns `true` if `interceptor.match` is omitted; invokes function matchers with `record`; checks inclusion if `match` is an array of `LogLevel`; checks all specified `levels`, `modules`, and `services` arrays if `match` is a rule object (missing `record.module` / `record.service` fails the respective check). |
| `CustomLogInterceptorOptions` | Interface | `{ readonly name?: string \| undefined; readonly match?: LogInterceptorMatcher \| undefined; }` | Options accepted by `createLogInterceptor`. |

### `CoLogger` Class

Implements `Logger`. Runtime-agnostic structured logger shared by Node.js and browser entrypoints.

#### Constructor

```ts
new CoLogger(
    runtime: SharedRuntime,
    options?: {
        readonly service?: string | undefined;
        readonly module?: string | undefined;
        readonly bindings?: LogMeta | undefined;
    },
)
```

Default `options = {}`. Copies `options.bindings` shallowly (`{ ...options.bindings }`) or initializes `{}`. Assigns `runtime.redactor` to the symbol property `[INTERNAL_REDACTOR]`.

#### Properties

| Property | Type | Access | Description |
| --- | --- | --- | --- |
| `service` | `string \| undefined` | `readonly` | Service identifier for this logger instance. |
| `module` | `string \| undefined` | `readonly` | Module identifier for this logger instance. |
| `level` | `LogLevelWithSilent` | getter | Current minimum level from the shared runtime. |
| `environment` | `LogEnvironment` | getter | Active environment from the shared runtime. |
| `[INTERNAL_REDACTOR]` | `Redactor` | `readonly` | Internal symbol-keyed reference to the runtime's `Redactor` instance (symbol itself is module-internal, not exported from `@co-company/logger`). |

#### Methods

| Method | Signature | Return | Description |
| --- | --- | --- | --- |
| `isLevelEnabled` | `(level: LogLevel)` | `boolean` | Delegates to `shouldLog(level, this.runtime.level)`. |
| `setLevel` | `(level: LogLevelWithSilent)` | `void` | Mutates `runtime.level`. Affects the root logger and all children sharing the runtime. |
| `setTransports` | `(transports: readonly LogTransport[])` | `void` | Replaces `runtime.transports` with a shallow copy `[...transports]`. Affects the root logger and all children sharing the runtime. |
| `silence` | `()` | `void` | Sets `runtime.level = "silent"`. |
| `use` | `(interceptor: LogInterceptor)` | `LogInterceptorDisposer` | Appends `interceptor` to `runtime.interceptors` and returns a disposer `() => void` that removes it. |
| `removeInterceptor` | `(target: LogInterceptor \| string)` | `boolean` | Removes the first interceptor matching by reference or by `name` (when `target` is a string). Returns `true` if removed, `false` if not found. |
| `getInterceptors` | `()` | `readonly LogInterceptor[]` | Returns a shallow copy `[...this.runtime.interceptors]`. |
| `trace` / `debug` / `info` / `warn` / `error` / `fatal` | `(message: string, context?: LogMeta): void`<br>`(context: LogMeta, message: string): void`<br>`(error: Error, message?: string): void` | `void` | Emits a structured log record at the corresponding level. When passed `(error, message?)`, uses `message` if non-empty string, otherwise `error.message \|\| error.name`. When passed `(context, message)` with non-string `message`, defaults message to `""`. |
| `child` | `(bindings: LogMeta & { readonly module?: string; readonly service?: string })` | `Logger` | Creates a new `CoLogger` sharing the same `SharedRuntime`. Overrides `service`/`module` if provided (otherwise inherits) and shallow-merges `bindings` on top of parent bindings. |
| `flush` | `()` | `Promise<void>` | Awaits `transport.flush()` for all transports implementing `flush` via `Promise.allSettled`. Reports rejections to `onTransportError`. |
| `close` | `()` | `Promise<void>` | First calls `await this.flush()`, then awaits `transport.close()` for all transports implementing `close` via `Promise.allSettled`. Reports rejections to `onTransportError`. |

> **Child logger shared runtime:** Mutating level (`setLevel`, `silence`), transports (`setTransports`), or interceptors (`use`, `removeInterceptor`) on either a parent or child logger updates the shared runtime for all loggers created from the same `createLogger(...)` call.

> **Proxy `.child(...)` caching:** When calling `logger.child(bindings)` on the global `logger` proxy, the returned proxy caches its resolved child target per active logger identity. Whenever `configureLogger(...)` replaces the active default logger, the next access automatically rebuilds the child logger with the combined bindings.

### Module-Internal Exports (`src/core/co-logger.ts`)

These symbols are exported from `src/core/co-logger.ts` for internal reuse across Node.js and browser entrypoints, and are **not** re-exported from `@co-company/logger`:

| Symbol | Kind | Notes |
| --- | --- | --- |
| `INTERNAL_REDACTOR` | `const` symbol | `Symbol.for("@co-company/logger/internal-redactor")`. Used internally to access a logger's `Redactor`. |
| `SharedRuntime` | `interface` | Internal mutable/readonly runtime state shared across a `CoLogger` and its children (`project`, `version`, `environment`, `includeHostMetadata`, `pid`, `hostname`, `timestamp`, `jsonPreset`, `defaultFormatter`, `prettyFormatter`, `jsonFormatter`, `redactor`, `serialization`, `transports`, `interceptors`, `contextStore`, `clock`, `onTransportError`, `level`). |
| `createGlobalLoggerProxy` | `function` | `(getActive: () => Logger, childBindings?: LogMeta & { readonly module?: string; readonly service?: string }) => Logger`. Builds the dynamic global proxy used by `logger`. |

---

### Core Types & Interfaces (`src/types.ts`)

All 21 types and interfaces below are re-exported from `@co-company/logger`.

#### Primitive Union & Alias Types

| Type | Definition |
| --- | --- |
| `LogLevel` | `"trace" \| "debug" \| "info" \| "warn" \| "error" \| "fatal"` |
| `LogLevelWithSilent` | `LogLevel \| "silent"` |
| `LogEnvironment` | `"development" \| "test" \| "staging" \| "production"` |
| `LogOutputFormat` | `"pretty" \| "json"` |
| `JsonSchemaPreset` | `"standard" \| "gcp" \| "otel"` |
| `TimestampFormat` | `"iso" \| "local" \| "time" \| "epoch" \| "none" \| ((instant: Temporal.Instant) => string)` |
| `ColorMode` | `boolean \| "auto"` |
| `LogMeta` | `Record<string, unknown>` |
| `LogInterceptorDisposer` | `() => void` |
| `LogInterceptorMatcher` | `readonly LogLevel[] \| { readonly levels?: readonly LogLevel[] \| undefined; readonly modules?: readonly string[] \| undefined; readonly services?: readonly string[] \| undefined } \| ((record: LogRecord) => boolean)` |

#### `LoggerConfig`

| Option | Type | Default (via `createLogger`) | Description |
| --- | --- | --- | --- |
| `level` | `LogLevelWithSilent` | Env `LOG_LEVEL` or preset level (`debug` dev, `silent` test, `info` staging/prod) | Minimum log level emitted. |
| `format` | `LogOutputFormat \| LogFormatter` | Env `LOG_FORMAT` or preset format (`pretty` dev, `json` others) | Output formatter preset or custom `LogFormatter`. |
| `jsonPreset` | `JsonSchemaPreset` | Env `LOG_JSON_PRESET` or `"standard"` | JSON schema shape used by the built-in JSON formatter. |
| `project` | `string` | Env `LOG_PROJECT` or `undefined` | Project / namespace identifier attached to records. |
| `service` | `string` | Env `LOG_SERVICE` or `undefined` | Service name attached to records. |
| `module` | `string` | `undefined` | Default module name attached to records. |
| `version` | `string` | `undefined` | Service version string attached to records. |
| `environment` | `LogEnvironment` | `resolveEnvironment()` (falls back to `"development"`) | Target environment controlling preset defaults. |
| `defaultContext` | `LogMeta` | `undefined` | Base metadata bindings merged into every log record. |
| `colors` | `ColorMode` | Env `NO_COLOR`/`LOG_COLORS` or preset colors (`"auto"` dev, `false` others) | ANSI color mode for the pretty formatter. |
| `timestamp` | `TimestampFormat` | Env `LOG_TIMESTAMP_FORMAT`, else `"iso"` for JSON or preset timestamp | Timestamp formatting strategy or custom function. |
| `includeHostMetadata` | `boolean` | Preset (`false` dev/test, `true` staging/prod) | When `true`, includes `pid` and `hostname` on emitted records. |
| `transports` | `readonly LogTransport[]` | `[new ConsoleTransport()]` (when omitted or empty) | Output sinks receiving formatted and structured records. |
| `interceptors` | `readonly LogInterceptor[]` | `[]` | Initial interceptor pipeline executed before formatting/dispatch. |
| `redaction` | `RedactionOptions` | Redactor defaults (`enabled: true`) | Security redaction configuration. |
| `serialization` | `SerializationOptions` | Serializer defaults with `includeStack: envPreset.includeStack` | Value/error serialization limits and custom error serializer. |
| `contextStore` | `ContextStoreReader \| false` | `defaultLogContext` | Ambient context store reader, or `false` to disable automatic ambient context lookup. |
| `clock` | `() => Temporal.Instant` | `() => Temporal.Now.instant()` | Injectable clock returning a `Temporal.Instant` (useful for deterministic tests). |
| `onTransportError` | `(error: unknown, transportName: string) => void` | Writes formatted message to `process.stderr` | Error handler for interceptor failures, transport write failures, and flush/close rejections. |

#### `LogRecord`

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `timestamp` | `Temporal.Instant` | Yes | Instant produced by `clock()`. |
| `formattedTimestamp` | `string \| number \| undefined` | Yes | Result of `formatTimestamp(timestamp, runtime.timestamp)`. |
| `level` | `LogLevel` | Yes | Log level name. |
| `levelValue` | `number` | Yes | Numeric level value (`10`–`60`). |
| `severity` | `string` | Yes | Cloud/OTel severity label (`DEBUG`, `INFO`, `WARNING`, `ERROR`, `CRITICAL`). |
| `message` | `string` | Yes | Redacted/sanitized log message. |
| `environment` | `LogEnvironment` | Yes | Runtime environment name. |
| `project` | `string` | No | Project identifier if configured. |
| `service` | `string` | No | Service identifier if set. |
| `module` | `string` | No | Module identifier if set. |
| `version` | `string` | No | Service version if configured. |
| `pid` | `number` | No | Process ID when `includeHostMetadata` is `true` and `pid` is defined. |
| `hostname` | `string` | No | Hostname when `includeHostMetadata` is `true` and `hostname` is defined. |
| `correlationId` | `string` | No | Promoted and sanitized correlation ID. |
| `requestId` | `string` | No | Promoted and sanitized request ID. |
| `traceId` | `string` | No | Promoted and sanitized trace ID. |
| `spanId` | `string` | No | Promoted and sanitized span ID. |
| `tenantId` | `string` | No | Promoted and sanitized tenant ID. |
| `userId` | `string` | No | Promoted and sanitized user ID. |
| `context` | `LogMeta` | No | Serialized remaining metadata (omitted when empty). |
| `error` | `SerializedError` | No | Serialized primary error (omitted when none). |

#### `LogContext`

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `correlationId` | `string` | No | Request correlation ID (promoted to top-level `LogRecord`). |
| `requestId` | `string` | No | Request ID (promoted to top-level `LogRecord`). |
| `traceId` | `string` | No | Distributed trace ID (promoted to top-level `LogRecord`). |
| `spanId` | `string` | No | Distributed span ID (promoted to top-level `LogRecord`). |
| `tenantId` | `string` | No | Tenant identifier (promoted to top-level `LogRecord`). |
| `userId` | `string` | No | User identifier (promoted to top-level `LogRecord`). |
| `sessionId` | `string` | No | Session ID (stays inside `record.context`). |
| `[key: string]` | `unknown` | No | Arbitrary additional context keys. |

#### `SerializedError`

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | `string` | Yes | Error name (defaults to `"Error"` when empty). |
| `message` | `string` | Yes | Sanitized and truncated error message. |
| `code` | `string \| number` | No | Error code if string or number. |
| `statusCode` | `number` | No | Finite numeric `statusCode` (or fallback `status`) from the error object. |
| `stack` | `string` | No | Sanitized/truncated stack trace when enabled for the log level. |
| `cause` | `SerializedError \| unknown` | No | Recursively serialized error cause (up to `maxErrorCauseDepth`). |
| `errors` | `readonly unknown[]` | No | Inner errors for `AggregateError` (capped by `maxArrayLength`). |
| `details` | `unknown` | No | Serialized `error.details` property if present. |

#### `LogFormatter`, `LogTransport`, `LogInterceptor`, `ContextStoreReader`

| Interface | Members |
| --- | --- |
| `LogFormatter` | `format(record: LogRecord): string` |
| `LogTransport` | `readonly name?: string`, `readonly minLevel?: LogLevelWithSilent`, `readonly format?: LogOutputFormat \| LogFormatter`, `write(record: LogRecord, formatted: string): void`, `flush?(): Promise<void> \| void`, `close?(): Promise<void> \| void` |
| `LogInterceptor` | `readonly name?: string \| undefined`, `readonly match?: LogInterceptorMatcher \| undefined`, `onLog(record: LogRecord): LogRecord \| false \| void` |
| `ContextStoreReader` | `get(): LogContext \| undefined` |

#### `RedactionOptions`

| Option | Type | Default (in `createRedactor`) | Description |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `true` | Enables or disables all redaction and string sanitization. |
| `replacement` | `string` | `"[REDACTED]"` | Replacement string for redacted values/secrets. |
| `keys` | `readonly string[]` | `[]` (merged with `DEFAULT_SENSITIVE_KEYS`) | Additional case-insensitive exact key names to redact. |
| `keyPatterns` | `readonly RegExp[]` | `[]` (merged with `DEFAULT_SENSITIVE_KEY_PATTERNS`) | Additional regex patterns matched against lowercased keys. |
| `allowKeys` | `readonly string[]` | `[]` | Case-insensitive key allowlist bypassing key-name redaction. |
| `sanitizeStrings` | `boolean` | `true` | Redacts private key blocks, Bearer/Basic headers, JWTs, and URL credentials inside strings. |
| `redactUrls` | `boolean` | `true` | Redacts credentials and sensitive query params in URLs and query strings. |
| `redactPiiEmails` | `boolean` | `false` | Masks email addresses (`al***@domain.com`). |
| `sanitizeControlChars` | `boolean` | `true` | Strips ANSI escape codes and control characters; escapes newlines as `\n` unless allowed. |
| `customRedactor` | `(key: string, value: unknown) => unknown` | `undefined` | Custom override; returning any value other than `undefined` replaces the field value. |

#### `SerializationOptions`

| Option | Type | Default (in `resolveSerializationOptions`) | Description |
| --- | --- | --- | --- |
| `maxDepth` | `number` | `6` | Maximum recursion depth for nested objects/arrays. |
| `maxArrayLength` | `number` | `50` | Maximum elements serialized for arrays, `Map`, `Set`, and `AggregateError.errors`. |
| `maxStringLength` | `number` | `4096` | Maximum string length before truncation (`stack` uses `maxStringLength * 2`). |
| `includeStack` | `boolean \| "errors-only"` | Env preset (`true` dev/test, `"errors-only"` staging/prod) | Controls stack trace emission (`"errors-only"` emits on `"error"` and `"fatal"`). |
| `maxErrorCauseDepth` | `number` | `4` | Maximum nested `error.cause` chain depth. |
| `errorSerializer` | `(error: Error) => SerializedError` | `undefined` | Custom function bypassing built-in error serialization. |

---

## Examples

### 1. Quick start: configure once, import `logger` everywhere

```ts
// src/bootstrap.ts
import { configureLogger, logger } from '@co-company/logger';

configureLogger({
    project: 'commerce-platform',
    service: 'orders-api',
    version: '2.4.0',
    level: 'info',
});

logger.info('Service started', { port: 3000 });
```

```ts
// src/modules/orders/order-service.ts
import { logger } from '@co-company/logger';

// Safe at module top-level even if imported before bootstrap.ts runs:
// the dynamic proxy picks up project, service, level, and transports later.
const log = logger.child({ module: 'OrderService' });

export function submitOrder(orderId: string, totalCents: number): void {
    // Message first, metadata second
    log.info('Submitting order', { orderId, totalCents });

    // Metadata first, message second (equivalent call shape)
    log.debug({ orderId, stage: 'validation' }, 'Validating inventory');
}
```

### 2. Error handling & child logger composition

```ts
import { createLogger, type LogMeta } from '@co-company/logger';

const apiLogger = createLogger({
    service: 'billing-worker',
    environment: 'production',
    defaultContext: { region: 'us-east-1' },
});

const invoiceLog = apiLogger.child({ module: 'InvoiceProcessor', tenantId: 'tenant-42' });

export async function processInvoice(invoiceId: string): Promise<void> {
    try {
        throw new Error('Payment gateway timeout');
    } catch (cause) {
        const err = new Error('Failed to charge invoice', { cause });

        // Overload 3: direct Error instance with optional override message
        invoiceLog.error(err, 'Invoice charge failed');

        // Metadata promotion: `err` / `error` inside meta is also promoted to record.error
        const meta: LogMeta = { invoiceId, err };
        invoiceLog.warn('Retrying charge later', meta);
    }
}

// Graceful shutdown flushes and closes all transports
await apiLogger.close();
```

### 3. Interceptors: filtering, sampling & record enrichment

```ts
import {
    createLogger,
    createLogInterceptor,
    matchesLogInterceptor,
    type LogRecord,
} from '@co-company/logger';

const healthCheckFilter = createLogInterceptor(
    (record) => {
        if (record.context?.path === '/healthz') {
            return false; // Drop health-check noise
        }
    },
    {
        name: 'drop-healthz',
        match: { levels: ['debug', 'info'], modules: ['HttpRouter'] },
    },
);

const enrichWithAuditFlag = createLogInterceptor(
    (record: LogRecord) => ({
        ...record,
        context: {
            ...(record.context ?? {}),
            auditedAt: Temporal.Now.instant().toString(),
        },
    }),
    {
        name: 'audit-tagger',
        match: ['error', 'fatal'],
    },
);

const appLog = createLogger({
    service: 'auth-api',
    interceptors: [healthCheckFilter],
});

// Dynamically add and later remove an interceptor
const disposeAudit = appLog.use(enrichWithAuditFlag);

// Verify matcher manually if needed
const sampleRecord: LogRecord = {
    timestamp: Temporal.Now.instant(),
    formattedTimestamp: Temporal.Now.instant().toString(),
    level: 'info',
    levelValue: 30,
    severity: 'INFO',
    message: 'GET /healthz',
    environment: 'development',
    module: 'HttpRouter',
};
const matched = matchesLogInterceptor(healthCheckFilter, sampleRecord); // true

// Cleanup by disposer or by name
disposeAudit();
appLog.removeInterceptor('drop-healthz');
```

### 4. Isolated unit testing with deterministic `Temporal` clock & `resetLogger`

```ts
import {
    configureLogger,
    isLoggerConfigured,
    logger,
    MemoryTransport,
    resetLogger,
    silenceLogger,
} from '@co-company/logger';

const fixedInstant = Temporal.Instant.from('2026-12-31T18:00:00Z');
const memory = new MemoryTransport();

configureLogger({
    service: 'test-service',
    level: 'debug',
    transports: [memory],
    contextStore: false,
    clock: () => fixedInstant,
    onTransportError: (err, transportName) => {
        throw new Error(`Transport ${transportName} failed: ${String(err)}`);
    },
});

console.assert(isLoggerConfigured() === true);
logger.info('Deterministic event', { userId: 'usr-99' });

// Silence temporarily without replacing the instance
silenceLogger();
logger.error('This record will not be recorded');

// Reset singleton between tests
resetLogger();
console.assert(isLoggerConfigured() === false);
```
