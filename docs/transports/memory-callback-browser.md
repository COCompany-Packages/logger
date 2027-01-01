> **Language:** **English** | [Español](./memory-callback-browser.es.md) · [Package README](../../README.md)

# Memory, Callback & Browser Console Transports

```ts
import {
  MemoryTransport,
  CallbackTransport,
  BrowserConsoleTransport,
  type MemoryLogEntry,
  type MemoryTransportOptions,
  type CallbackTransportOptions,
  type BrowserConsoleSink,
  type BrowserConsoleTransportOptions,
} from '@co-company/logger/transports';
```

> All three transports and their types have **zero `node:*` dependencies** and are also re-exported from both `@co-company/logger` and `@co-company/logger/browser`.

## Overview & When to Use

| Transport | Best For | Default `name` | Lifecycle Hooks | Runtime Support |
| --- | --- | --- | --- | --- |
| `MemoryTransport` | Unit tests, assertions on structured records/formatted lines, bounded in-app diagnostic rings | `"memory"` | None | Node.js, Browser, SSR, Web Workers |
| `CallbackTransport` | External observability sinks (Datadog, Grafana Loki, Sentry, OpenTelemetry, HTTP collectors, queues) | `"callback"` | `flush()`, `close()` | Node.js, Browser, SSR, Web Workers |
| `BrowserConsoleTransport` | Browser DevTools, Web Workers, Angular apps, and SSR-safe console output | `"browser-console"` | None | Browser, SSR, Web Workers, Node.js |

> Unlike `ConsoleTransport`, `StreamTransport`, and `FileTransport`, none of these three transports append a trailing `\n` to `formatted`.

---

## API Reference

### `MemoryLogEntry` (interface)

Single entry stored inside `MemoryTransport`.

| Property | Type | Readonly | Description |
| --- | --- | --- | --- |
| `record` | `LogRecord` | Yes | Structured log record after redaction, serialization, and interceptors. |
| `formatted` | `string` | Yes | Formatted output string produced by the resolved formatter. |

### `MemoryTransportOptions` (interface)

Configuration object passed to `new MemoryTransport(options?)`.

| Option | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"memory"` | Transport identifier used in `onTransportError` diagnostics. |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Minimum severity accepted by this transport. |
| `format` | `LogOutputFormat \| LogFormatter` | No | `undefined` | Output format override (`"pretty"`, `"json"`, or custom `LogFormatter`). Uses the logger's default formatter when omitted. |
| `maxEntries` | `number` | No | `1000` | Maximum number of retained entries (FIFO eviction of oldest entries). Must be finite; normalized with `Math.max(0, Math.floor(maxEntries))`. Non-finite or `undefined` values fall back to `1000`. When `0`, `write()` is a no-op. |

### `MemoryTransport` (class)

In-memory ring-buffer transport implementing `LogTransport`.

```ts
new MemoryTransport(options?: MemoryTransportOptions)
```

#### Properties & Getters

| Member | Type | Readonly | Description |
| --- | --- | --- | --- |
| `name` | `string` | Yes | Resolved transport name (`options.name ?? "memory"`). |
| `minLevel` | `LogLevelWithSilent \| undefined` | Yes | Optional per-transport level threshold (only assigned when `options.minLevel !== undefined`). |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | Yes | Optional format override (only assigned when `options.format !== undefined`). |
| `entries` (getter) | `readonly MemoryLogEntry[]` | Yes | Shallow copy (`[...this.buffer]`) of retained `{ record, formatted }` entries. |
| `records` (getter) | `readonly LogRecord[]` | Yes | Newly mapped array containing each entry's `record`. |
| `lines` (getter) | `readonly string[]` | Yes | Newly mapped array containing each entry's `formatted` string. |

#### Methods

| Method | Signature | Return Type | Description |
| --- | --- | --- | --- |
| `write` | `write(record: LogRecord, formatted: string): void` | `void` | Returns immediately if `maxEntries === 0`. Evicts the oldest entry (`shift()`) while `buffer.length >= maxEntries`, then appends `{ record, formatted }`. |
| `clear` | `clear(): void` | `void` | Clears all retained entries (`buffer.length = 0`). |

#### Thrown / Propagated Errors

- `MemoryTransport` does not throw errors during normal operation.

---

### `CallbackTransportOptions` (interface)

Configuration object passed to `new CallbackTransport(options)`.

| Option | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"callback"` | Transport identifier used in `onTransportError` diagnostics. |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Minimum severity accepted by this transport. |
| `format` | `LogOutputFormat \| LogFormatter` | No | `undefined` | Output format override (`"pretty"`, `"json"`, or custom `LogFormatter`). Uses the logger's default formatter when omitted. |
| `onLog` | `(record: LogRecord, formatted: string) => void` | **Yes** | — | Invoked synchronously for every accepted log entry. |
| `onFlush` | `() => Promise<void> \| void` | No | `undefined` | Optional hook awaited when `flush()` is called. |
| `onClose` | `() => Promise<void> \| void` | No | `undefined` | Optional hook awaited when `close()` is called. |

### `CallbackTransport` (class)

Flexible transport adapter implementing `LogTransport` for integrating external collectors and custom pipelines.

```ts
new CallbackTransport(options: CallbackTransportOptions)
```

#### Properties

| Property | Type | Readonly | Description |
| --- | --- | --- | --- |
| `name` | `string` | Yes | Resolved transport name (`options.name ?? "callback"`). |
| `minLevel` | `LogLevelWithSilent \| undefined` | Yes | Optional per-transport level threshold (only assigned when `options.minLevel !== undefined`). |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | Yes | Optional format override (only assigned when `options.format !== undefined`). |

#### Methods

| Method | Signature | Return Type | Description |
| --- | --- | --- | --- |
| `write` | `write(record: LogRecord, formatted: string): void` | `void` | Calls `this.onLog(record, formatted)`. |
| `flush` | `async flush(): Promise<void>` | `Promise<void>` | Awaits `this.onFlush?.()`. |
| `close` | `async close(): Promise<void>` | `Promise<void>` | Awaits `this.onClose?.()`. Note that `CoLogger.close()` automatically calls `flush()` before `close()`. |

#### Thrown / Propagated Errors

- Exceptions thrown by `onLog`, or errors/rejections from `onFlush` and `onClose`, propagate when called directly, or are caught by `CoLogger` and routed to `onTransportError(error, transport.name)`.
- `onLog` is invoked synchronously without awaiting a returned promise. If you perform async I/O inside `onLog`, buffer or track pending promises yourself and await them in `onFlush`/`onClose` so you avoid unhandled promise rejections.

---

### `BrowserConsoleSink` (interface)

Minimal console-like interface accepted by `BrowserConsoleTransport`.

| Method | Signature | Required | Description |
| --- | --- | --- | --- |
| `debug` | `debug?(...args: unknown[]): void` | No | Used for `trace` and `debug` levels (falls back to `log`). |
| `info` | `info?(...args: unknown[]): void` | No | Used for `info` level (falls back to `log`). |
| `warn` | `warn?(...args: unknown[]): void` | No | Used for `warn` level (falls back to `log`). |
| `error` | `error?(...args: unknown[]): void` | No | Used for `error` and `fatal` levels (falls back to `log`). |
| `log` | `log?(...args: unknown[]): void` | No | Fallback method when the level-specific method is undefined. |

### `BrowserConsoleTransportOptions` (interface)

Configuration object passed to `new BrowserConsoleTransport(options?)`.

| Option | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"browser-console"` | Transport identifier used in `onTransportError` diagnostics. |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Minimum severity accepted by this transport. |
| `format` | `LogOutputFormat \| LogFormatter` | No | `undefined` | Output format override (`"pretty"`, `"json"`, or custom `LogFormatter`). Uses the logger's default formatter when omitted. |
| `passStructuredMeta` | `boolean` | No | `false` | When `true`, passes `record.context` (if defined) and `record.error` (if defined) as secondary DevTools arguments for interactive object inspection. |
| `sink` | `BrowserConsoleSink` | No | `globalThis.console` | Custom console sink override. |

### `BrowserConsoleTransport` (class)

Browser-compatible DevTools console transport implementing `LogTransport` with zero `node:*` dependencies.

```ts
new BrowserConsoleTransport(options?: BrowserConsoleTransportOptions)
```

#### Properties

| Property | Type | Readonly | Description |
| --- | --- | --- | --- |
| `name` | `string` | Yes | Resolved transport name (`options.name ?? "browser-console"`). |
| `minLevel` | `LogLevelWithSilent \| undefined` | Yes | Optional per-transport level threshold (only assigned when `options.minLevel !== undefined`). |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | Yes | Optional format override (only assigned when `options.format !== undefined`). |

#### Level-to-Method Mapping

| `record.level` | Primary Sink Method | Fallback Method |
| --- | --- | --- |
| `"trace"`, `"debug"` | `sink.debug` | `sink.log` |
| `"info"` | `sink.info` | `sink.log` |
| `"warn"` | `sink.warn` | `sink.log` |
| `"error"`, `"fatal"` | `sink.error` | `sink.log` |

Methods are invoked with `fn?.call(this.sink, formatted, ...extra)` to preserve the receiver `this` binding on native browser `console` objects. If neither the primary method nor `log` exists, the call is a silent no-op.

#### Methods

| Method | Signature | Return Type | Description |
| --- | --- | --- | --- |
| `write` | `write(record: LogRecord, formatted: string): void` | `void` | Collects optional `record.context` and `record.error` (in that order) when `passStructuredMeta` is `true`, selects the mapped console method (falling back to `sink.log`), and invokes it with `(formatted, ...extra)`. |

#### Thrown / Propagated Errors

- `BrowserConsoleTransport` does not throw its own errors. Any error thrown by a custom `sink` method propagates when called standalone, or is caught by `CoLogger` and forwarded to `onTransportError(error, transport.name)`. (On `@co-company/logger/browser`, the default `onTransportError` is a no-op `() => undefined`.)

---

## Examples

### 1. Quick Start — Assertions in Unit Tests with `MemoryTransport`

```ts
import assert from 'node:assert/strict';
import { createLogger } from '@co-company/logger';
import { MemoryTransport } from '@co-company/logger/transports';

const memory = new MemoryTransport({
  maxEntries: 50,
  format: 'json',
});

const log = createLogger({
  service: 'checkout-service',
  level: 'debug',
  clock: () => Temporal.Instant.from('2026-12-31T18:00:00Z'),
  transports: [memory],
});

log.info('Cart validated', { itemCount: 3 });
log.warn('Coupon expired', { code: 'WINTER26' });

assert.equal(memory.entries.length, 2);
assert.equal(memory.records[1]?.level, 'warn');
assert.equal(memory.records[1]?.context?.code, 'WINTER26');
assert.ok(memory.lines[0]?.includes('"Cart validated"'));

memory.clear();
assert.equal(memory.entries.length, 0);
```

### 2. Batched HTTP Collector with `CallbackTransport`

Buffer log records synchronously inside `onLog`, flush them on demand or threshold, and drain remaining entries cleanly on `close()`:

```ts
import { createLogger, type LogRecord } from '@co-company/logger';
import { CallbackTransport } from '@co-company/logger/transports';

const batch: LogRecord[] = [];
let inFlight: Promise<void> = Promise.resolve();

async function sendBatch(records: LogRecord[]): Promise<void> {
  if (records.length === 0) return;
  await fetch('https://telemetry.example.com/v1/logs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      sentAt: Temporal.Now.instant().toString(),
      records: records.map((r) => ({ ...r, timestamp: r.timestamp.toString() })),
    }),
  });
}

const log = createLogger({
  service: 'notifications-api',
  onTransportError(err, name) {
    process.stderr.write(`Transport ${name} error: ${err instanceof Error ? err.message : String(err)}\n`);
  },
  transports: [
    new CallbackTransport({
      name: 'http-batch-collector',
      minLevel: 'info',
      onLog(record) {
        batch.push(record);
        if (batch.length >= 25) {
          const payload = batch.splice(0, batch.length);
          inFlight = inFlight.then(() => sendBatch(payload)).catch(() => undefined);
        }
      },
      async onFlush() {
        await inFlight;
        const payload = batch.splice(0, batch.length);
        await sendBatch(payload);
      },
      async onClose() {
        // CoLogger.close() already runs flush() before close()
        batch.length = 0;
      },
    }),
  ],
});

log.info('Email queued', { template: 'welcome-v3' });
await log.flush();
await log.close();
```

### 3. Browser / SSR-Safe Logging with `BrowserConsoleTransport`

Use `@co-company/logger/browser` (or `@co-company/logger/transports`) with `passStructuredMeta: true` to keep DevTools objects expandable, alongside a bounded `MemoryTransport` for in-app bug reports:

```ts
import { createBrowserLogger } from '@co-company/logger/browser';
import {
  BrowserConsoleTransport,
  MemoryTransport,
} from '@co-company/logger/transports';

const recentDiagnostics = new MemoryTransport({
  name: 'bug-report-ring',
  maxEntries: 200,
  format: 'json',
});

export const webLogger = createBrowserLogger({
  service: 'customer-portal',
  environment: 'production',
  level: 'info',
  transports: [
    new BrowserConsoleTransport({
      minLevel: 'warn',
      passStructuredMeta: true, // passes `context` and `error` as extra DevTools args
    }),
    recentDiagnostics,
  ],
});

webLogger.info('Session resumed', {
  resumedAt: Temporal.Now.instant().toString(),
});
webLogger.error(new Error('Failed to load preferences'), 'Preferences sync failed');

// Later, when a user submits a support ticket, attach `recentDiagnostics.lines`
```

### 4. Custom Minimal `BrowserConsoleSink` with Fallback to `log()`

Verify how `BrowserConsoleTransport` falls back to `sink.log` when level-specific methods are absent:

```ts
import { createBrowserLogger } from '@co-company/logger/browser';
import {
  BrowserConsoleTransport,
  type BrowserConsoleSink,
} from '@co-company/logger/transports';

const captured: unknown[][] = [];
const minimalSink: BrowserConsoleSink = {
  log(...args: unknown[]) {
    captured.push(args);
  },
};

const log = createBrowserLogger({
  service: 'worker-script',
  level: 'debug',
  transports: [
    new BrowserConsoleTransport({
      sink: minimalSink,
      passStructuredMeta: true,
    }),
  ],
});

log.debug('Worker initialized', { thread: 'bg-1' });
log.fatal('Unrecoverable state');
// Both calls fall back to `minimalSink.log` because `debug` and `error` are omitted
```

---

## See Also

- [`ConsoleTransport` & `StreamTransport`](./console-and-stream.md) — Node.js `stdout`/`stderr` and custom `Writable` streams
- [`FileTransport` & `RotatingFileTransport`](./file.md) — synchronous file logging and size-based rotation
