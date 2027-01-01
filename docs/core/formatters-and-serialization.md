> **Language:** **English** | [Español](./formatters-and-serialization.es.md) · [Package README](../../README.md)

# Formatters & Safe Serialization

```ts
import {
    createJsonFormatter,
    createPrettyFormatter,
    resolveColorsEnabled,
    resolveSerializationOptions,
    safeJsonStringify,
    serializeError,
    serializeValue,
    type JsonFormatterOptions,
    type PrettyFormatterOptions,
    type ResolvedSerializationOptions,
} from '@co-company/logger';
```

## Overview

This subsystem turns structured `LogRecord` objects into either machine-readable JSON (`src/formatters/json.ts`) or human-friendly terminal output (`src/formatters/pretty.ts`), and provides bounded, circular-safe, redaction-aware value and error serialization (`src/serialization/serializer.ts`).

### When to use each API

| Use case | Recommended API |
| --- | --- |
| Structured logs for ELK/Datadog/stdout, GCP Cloud Logging, or OpenTelemetry | `createJsonFormatter({ preset: 'standard' \| 'gcp' \| 'otel' })` |
| Readable local dev terminal output with optional ANSI colors | `createPrettyFormatter({ colors, shortIds, showService, showTimestamp })` |
| Detect whether ANSI colors should be enabled for the current environment | `resolveColorsEnabled(mode, env?)` |
| Safely serialize arbitrary JS values/errors with redaction and depth limits | `resolveSerializationOptions`, `serializeValue`, `serializeError` |
| Safely stringify payloads that may contain circular references or `BigInt` | `safeJsonStringify(value, space?)` |

---

## API Reference

### JSON Formatter (`src/formatters/json.ts`)

#### `JsonFormatterOptions`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `preset` | `JsonSchemaPreset` (`"standard" \| "gcp" \| "otel"`) | `"standard"` | Output payload schema preset. |
| `space` | `number` | `undefined` | Optional indentation passed to `safeJsonStringify(payload, space)`. |

#### `createJsonFormatter`

```ts
createJsonFormatter(options?: JsonFormatterOptions): LogFormatter
```

Default `options = {}`. Returns a `LogFormatter` whose `format(record)` method builds the preset payload and serializes it with `safeJsonStringify(payload, space)`.

#### Output schema by preset

| Preset | Always-included fields | Conditional / mapped fields |
| --- | --- | --- |
| `"standard"` | `level`, `levelValue`, `message`, `environment` | `timestamp` (when `formattedTimestamp !== undefined`), `project`, `service`, `module`, `version`, `pid`, `hostname`, `correlationId`, `requestId`, `traceId`, `spanId`, `tenantId`, `userId`, `context` (when non-empty), `error` |
| `"gcp"` | `severity`, `message`, `time` (`formattedTimestamp ?? timestamp.toString()`), `level`, `environment` | `project`, `service`, `module`, `version`, `correlationId`, `requestId`, `tenantId`, `userId`, `logging.googleapis.com/trace` (from `traceId`), `logging.googleapis.com/spanId` (from `spanId`), `context` (when non-empty), `error`, `stack_trace` (from `error.stack`) |
| `"otel"` | `Timestamp` (`timestamp.epochNanoseconds.toString()`), `ObservedTimestamp` (`formattedTimestamp ?? timestamp.toString()`), `SeverityText` (`level.toUpperCase()`), `SeverityNumber` (`OTEL_SEVERITY_NUMBERS[level]`), `Body` (`message`), `Resource`, `Attributes` | `TraceId`, `SpanId`. `Resource` includes `deployment.environment`, plus optional `service.name`, `service.version`, `service.namespace` (`project`), `host.name`, `process.pid`. `Attributes` starts from `record.context` and adds optional `code.module`, `correlation.id`, `request.id`, `tenant.id`, `enduser.id`, `exception.type`, `exception.message`, `exception.stacktrace`. |

---

### Pretty Formatter (`src/formatters/pretty.ts`)

#### `PrettyFormatterOptions`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `colors` | `ColorMode` (`boolean \| "auto"`) | `undefined` (auto-detected) | Passed to `resolveColorsEnabled(options.colors)` once when creating the formatter. |
| `shortIds` | `boolean` | `true` | Truncates context badge IDs longer than 10 characters to their first 8 characters. |
| `showService` | `boolean` | `true` | Renders `[service:module]` (or `[service]` / `[module]`) when either is present. |
| `showTimestamp` | `boolean` | `true` | Renders `record.formattedTimestamp` when defined. |

#### `resolveColorsEnabled`

```ts
resolveColorsEnabled(
    mode: ColorMode | undefined,
    env?: Record<string, string | undefined>,
): boolean
```

Default `env = typeof process !== "undefined" ? process.env : {}`. Resolution order:

1. If `typeof mode === "boolean"`, returns `mode`.
2. If `env.NO_COLOR !== undefined && env.NO_COLOR !== ""`, returns `false`.
3. If `env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== "0" && env.FORCE_COLOR.toLowerCase() !== "false"`, returns `true`.
4. If `env.CI` is truthy and neither `"0"` nor `"false"` (case-insensitive), returns `false`.
5. Otherwise returns `typeof process !== "undefined" ? Boolean(process.stdout?.isTTY) : false`.

#### `createPrettyFormatter`

```ts
createPrettyFormatter(options?: PrettyFormatterOptions): LogFormatter
```

Default `options = {}`. Formats a `LogRecord` as a single header line followed by optional nested context and error blocks:

- **Level badges:** `TRACE` (gray), `DEBUG` (cyan), `INFO ` (green, trailing space), `WARN ` (yellow, trailing space), `ERROR` (bright red), `FATAL` (white bold on red background). All level badges are bold when colors are enabled.
- **Scope badge:** `[service:module]` (blue) when `showService` is `true` and at least one is set.
- **Context badges:** Magenta bracketed list `[...]` using `req:` (`correlationId`, else `requestId`), `trace:` (`traceId`), `tenant:` (`tenantId`), `user:` (`userId`). Shortened to 8 chars when `shortIds` is `true` and length `> 10`.
- **Inline vs nested context:** Primitive/null values render inline after `|` as `key=value` (strings containing whitespace are JSON-quoted; numeric `statusCode` is colored bright red `>= 500`, yellow `>= 400`, cyan `>= 300`, green otherwise). Object/array values render on subsequent indented lines via `safeJsonStringify(value, 2)`.
- **Error block:** Indented 4 spaces. Prints `error.stack` line-by-line if non-empty, or `name: message (code=..., statusCode=...)`. Appends `details:` (pretty JSON) and recursive `Caused by:` blocks when present.

---

### Serialization (`src/serialization/serializer.ts`)

#### Default limits

| Limit constant | Default value |
| --- | --- |
| `maxDepth` | `6` |
| `maxArrayLength` | `50` |
| `maxStringLength` | `4096` (`stack` uses `maxStringLength * 2` = `8192`) |
| `maxErrorCauseDepth` | `4` |

#### `ResolvedSerializationOptions`

```ts
export interface ResolvedSerializationOptions {
    readonly maxDepth: number;
    readonly maxArrayLength: number;
    readonly maxStringLength: number;
    readonly includeStack: boolean | "errors-only";
    readonly maxErrorCauseDepth: number;
    readonly errorSerializer?: (error: Error) => SerializedError;
}
```

#### Functions

| Function | Signature | Behavior |
| --- | --- | --- |
| `resolveSerializationOptions` | `(options: SerializationOptions \| undefined, defaultIncludeStack: boolean \| "errors-only") => ResolvedSerializationOptions` | Fills defaults (`maxDepth: 6`, `maxArrayLength: 50`, `maxStringLength: 4096`, `includeStack: defaultIncludeStack`, `maxErrorCauseDepth: 4`) and preserves `errorSerializer` when provided. |
| `serializeError` | `(error: Error, redactor: Redactor, options: ResolvedSerializationOptions, level: LogLevel, causeDepth?: number, seen?: WeakSet<object>) => SerializedError` | Default `causeDepth = 0`, `seen = new WeakSet()`. Uses `options.errorSerializer(error)` if provided. Detects circular errors (`{ name: error.name \|\| "Error", message: "[Circular Error]" }`). Extracts `code` (string/number), finite numeric `statusCode` (or `error.status`), stack trace when `includeStack` allows (`"errors-only"` allows `"error"` and `"fatal"`), recursive `cause` (while `causeDepth < maxErrorCauseDepth`), `AggregateError.errors` (capped at `maxArrayLength`), and `error.details`. Sanitizes `message` and `stack` (`allowNewlines: true` for stack). |
| `serializeValue` | `(value: unknown, redactor: Redactor, options: ResolvedSerializationOptions, level: LogLevel, depth?: number, seen?: WeakSet<object>) => unknown` | Default `depth = 0`, `seen = new WeakSet()`. Handles primitives, `Temporal` types, `URL`, `RegExp`, `Buffer`, typed arrays, `Error`, `Array`, `Map`, `Set`, and plain objects. Enforces `maxDepth`, `maxArrayLength`, `maxStringLength`, redaction, and cycle protection. Uses `try { ... } finally { seen.delete(value); }` so shared (non-circular) references are serialized cleanly. |
| `safeJsonStringify` | `(value: unknown, space?: number) => string` | Calls `JSON.stringify(value, null, space)` (or without `space` when `undefined`). On failure (e.g., circular references or `BigInt`), converts via recursive helper replacing cycles with `"[Circular]"`, `BigInt` with `"<n>n"`, and invoking `toJSON()` methods when present before stringifying. |

#### Special value handling in `serializeValue`

| Input type / condition | Serialized output |
| --- | --- |
| `null`, `undefined`, `boolean` | Returned as-is (object entries with `undefined` value are omitted). |
| `number` | Returned as-is if finite; otherwise `String(value)` (`"NaN"`, `"Infinity"`, `"-Infinity"`). |
| `bigint` | `` `${value.toString()}n` `` |
| `string` | `redactor.sanitizeString(value)`, then truncated with `...[truncated <N> chars]` if longer than `maxStringLength`. |
| `symbol` | `value.toString()` |
| `function` | `` `[Function ${fn.name \|\| "anonymous"}]` `` |
| `Temporal.Instant`, `ZonedDateTime`, `PlainDate`, `PlainTime`, `PlainDateTime`, `Duration` | `value.toString()` |
| Legacy `[object Date]` | Calls `toJSON()` if it returns a string; otherwise `String(value)`. |
| `URL` | `redactor.sanitizeUrl(value.toString())` |
| `RegExp` | `value.toString()` |
| `Buffer` | `"[Buffer <byteLength> bytes]"` |
| `ArrayBuffer.isView` (typed arrays, `DataView`) | `"[<ConstructorName> <byteLength> bytes]"` |
| `Error` | Delegated to `serializeError(...)`. |
| `depth >= options.maxDepth` | `"[Array(<length>)]"` for arrays, `"[MaxDepth]"` for other objects. |
| Circular object reference | `"[Circular]"` |
| `Array` exceeding `maxArrayLength` | Trailing element `"...[<N> more items]"` |
| `Map` | Plain object; keys checked via `redactor.redactKeyValue`; truncated with `__truncated: "<N> more entries"`. |
| `Set` | Array; truncated with trailing `"...[<N> more items]"`. |
| Plain object | Keys with `undefined` skipped; remaining keys checked via `redactor.redactKeyValue` before recursing. |

---

## Examples

### 1. Quick start: switching between `standard`, `gcp`, and `otel` JSON presets

```ts
import { createJsonFormatter, createLogger, type LogRecord } from '@co-company/logger';

const instant = Temporal.Instant.from('2026-12-31T18:14:07.250Z');

const sample: LogRecord = {
    timestamp: instant,
    formattedTimestamp: instant.toString(),
    level: 'info',
    levelValue: 30,
    severity: 'INFO',
    message: 'Order dispatched',
    project: 'commerce',
    service: 'shipping-api',
    module: 'DispatchWorker',
    environment: 'production',
    traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
    spanId: '00f067aa0ba902b7',
    context: { orderId: 'ord-1024', carrier: 'DHL' },
};

const standard = createJsonFormatter({ preset: 'standard' });
const gcp = createJsonFormatter({ preset: 'gcp' });
const otel = createJsonFormatter({ preset: 'otel', space: 2 });

console.log(standard.format(sample));
console.log(gcp.format(sample));
console.log(otel.format(sample));

// Plug directly into createLogger
const gcpLogger = createLogger({
    service: 'shipping-api',
    format: gcp,
});
gcpLogger.info('Ready for dispatch');
```

### 2. Pretty formatter configuration & color detection

```ts
import {
    createLogger,
    createPrettyFormatter,
    resolveColorsEnabled,
} from '@co-company/logger';

// Check color behavior for a simulated CI environment
console.log(resolveColorsEnabled('auto', { CI: 'true' })); // false
console.log(resolveColorsEnabled('auto', { FORCE_COLOR: '1' })); // true
console.log(resolveColorsEnabled('auto', { NO_COLOR: '1', FORCE_COLOR: '1' })); // false
console.log(resolveColorsEnabled(true, { NO_COLOR: '1' })); // true (explicit boolean wins)

const compactPretty = createPrettyFormatter({
    colors: 'auto',
    shortIds: true,
    showService: true,
    showTimestamp: false,
});

const devLog = createLogger({
    service: 'gateway',
    module: 'Proxy',
    format: compactPretty,
});

devLog.info('HTTP response', {
    method: 'POST',
    path: '/v1/orders',
    statusCode: 201,
    correlationId: '9f4b2c1a-7e3d-4a5b-8c9d-0e1f2a3b4c5d',
    payload: { items: 2, note: 'Fragile item' },
});
```

### 3. Safe serialization of `Temporal`, `BigInt`, circular objects & `AggregateError`

```ts
import {
    createRedactor,
    resolveSerializationOptions,
    safeJsonStringify,
    serializeError,
    serializeValue,
} from '@co-company/logger';

const redactor = createRedactor({ redactPiiEmails: true });
const options = resolveSerializationOptions(
    { maxDepth: 4, maxArrayLength: 10, maxStringLength: 200 },
    'errors-only',
);

const cyclic: Record<string, unknown> = {
    createdOn: Temporal.PlainDate.from('2026-12-31'),
    amountWei: 1_000_000_000_000_000_000n,
    endpoint: new URL('https://api.example.com/v1/stream?token=supersecret&region=us'),
    contact: 'alice@example.com',
};
cyclic.self = cyclic;

const safeObj = serializeValue(cyclic, redactor, options, 'info');
console.log(safeJsonStringify(safeObj, 2));

const aggregate = new AggregateError(
    [new Error('Primary DB unreachable'), new Error('Replica timeout')],
    'All database nodes failed',
);
const serializedErr = serializeError(aggregate, redactor, options, 'error');
console.log(safeJsonStringify(serializedErr, 2));
```

### 4. Custom `errorSerializer` via `LoggerConfig`

```ts
import { createLogger, type SerializedError } from '@co-company/logger';

const customErrorLogger = createLogger({
    service: 'payments-api',
    serialization: {
        errorSerializer: (err): SerializedError => ({
            name: err.name,
            message: err.message,
            code: 'CUSTOM_APP_ERROR',
        }),
    },
});

customErrorLogger.error(new Error('Card declined'));
```
