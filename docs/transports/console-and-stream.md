> **Language:** **English** | [Español](./console-and-stream.es.md) · [Package README](../../README.md)

# Console & Stream Transports

```ts
import {
  ConsoleTransport,
  StreamTransport,
  type ConsoleTransportOptions,
  type StreamTransportOptions,
} from '@co-company/logger/transports';
```

> Both classes are also re-exported from the root `@co-company/logger` entrypoint.

## Overview & When to Use

`ConsoleTransport` and `StreamTransport` write formatted log lines to byte/text streams in Node.js services and CLI tools:

| Transport | Best For | Default Sink | Default `name` | Trailing Newline | Supports `close()` |
| --- | --- | --- | --- | --- | --- |
| `ConsoleTransport` | Local development, Docker/Kubernetes `stdout`/`stderr` capture, CLI tools | `process.stdout` & `process.stderr` | `"console"` | Appends `\n` if missing | No |
| `StreamTransport` | Custom `node:stream` `Writable` destinations (pipes, sockets, `PassThrough`, test buffers, third-party log streams) | Required (`options.stream`) | `"stream"` | Appends `\n` if missing | Yes (when `closeStreamOnClose: true`) |

- **Use `ConsoleTransport`** when you want standard process output splitting (`error`/`fatal` on `stderr`, lower levels on `stdout`) or need to inject lightweight `{ write(chunk: string): unknown }` mocks in tests.
- **Use `StreamTransport`** when writing to any Node.js `Writable` (or compatible duck-typed sink) and you want optional graceful shutdown via `await logger.close()`.
- **Browser / Edge runtimes:** Neither transport is re-exported from `@co-company/logger/browser`. For browser DevTools output with zero `node:*` dependencies, use [`BrowserConsoleTransport`](./memory-callback-browser.md) instead.

---

## Runtime & Formatting Behavior

When `CoLogger` dispatches a `LogRecord` to either transport:

1. **Per-transport level filtering:** If `transport.minLevel` is defined, records below that severity are skipped (`shouldLog(record.level, transport.minLevel)`).
2. **Per-transport formatting:** If `transport.format` is omitted (`undefined`), the logger's configured `defaultFormatter` is used. Setting `"pretty"` or `"json"` selects the logger's built-in formatter; passing a `LogFormatter` object (`{ format(record) }`) uses it directly.
3. **Newline normalization:** Both `ConsoleTransport.write()` and `StreamTransport.write()` append `\n` when `formatted` does not already end with `\n`.
4. **Error handling:** Exceptions thrown synchronously by `write()` (or rejections from `StreamTransport.close()`) are caught by `CoLogger` and forwarded to the logger's `onTransportError(error, transportName)` handler (defaulting to writing a warning line to `process.stderr`). Calling a transport directly outside `CoLogger` lets those errors propagate normally.

---

## API Reference

### `ConsoleTransportOptions` (interface)

Configuration object passed to `new ConsoleTransport(options?)`.

| Option | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"console"` | Transport identifier used in `onTransportError` diagnostics. |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Minimum severity accepted by this transport (falls back to the logger's level only). |
| `format` | `LogOutputFormat \| LogFormatter` | No | `undefined` | Output format override (`"pretty"`, `"json"`, or custom `LogFormatter`). Uses the logger's default formatter when omitted. |
| `stderrForErrors` | `boolean` | No | `true` | When `true`, `error` and `fatal` records write to `stderr` while lower levels write to `stdout`. When `false`, all levels write to `stdout`. |
| `stdout` | `{ write(chunk: string): unknown }` | No | `process.stdout` | Custom writer for non-error levels (and all levels when `stderrForErrors` is `false`). |
| `stderr` | `{ write(chunk: string): unknown }` | No | `process.stderr` | Custom writer for `error` and `fatal` records when `stderrForErrors` is `true`. |

### `ConsoleTransport` (class)

Implements `LogTransport`.

```ts
new ConsoleTransport(options?: ConsoleTransportOptions)
```

#### Properties

| Property | Type | Readonly | Description |
| --- | --- | --- | --- |
| `name` | `string` | Yes | Resolved transport name (`options.name ?? "console"`). |
| `minLevel` | `LogLevelWithSilent \| undefined` | Yes | Optional per-transport level threshold (only assigned when `options.minLevel !== undefined`). |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | Yes | Optional format override (only assigned when `options.format !== undefined`). |

#### Methods

| Method | Signature | Return Type | Description |
| --- | --- | --- | --- |
| `write` | `write(record: LogRecord, formatted: string): void` | `void` | Appends `\n` if missing, then writes to `this.stderr` when `stderrForErrors` is `true` and `record.level` is `"error"` or `"fatal"`; otherwise writes to `this.stdout`. |

#### Thrown / Propagated Errors

- `ConsoleTransport` does not throw its own errors. Any error thrown by `stdout.write(line)` or `stderr.write(line)` propagates directly when called standalone, or is captured by `CoLogger` and sent to `onTransportError(error, transport.name)`.
- In environments where `process` is unavailable, pass custom `stdout` and `stderr` objects to avoid a `ReferenceError` in the constructor.

---

### `StreamTransportOptions` (interface)

Configuration object passed to `new StreamTransport(options)`.

| Option | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"stream"` | Transport identifier used in `onTransportError` diagnostics. |
| `stream` | `Pick<Writable, "write"> & Partial<Pick<Writable, "end" \| "once" \| "off" \| "destroyed" \| "writableEnded">>` | **Yes** | — | Target Node.js `Writable` stream or duck-typed writable sink. Only `write` is required; `end`, `once`, `off`, `destroyed`, and `writableEnded` are used during `close()`. |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Minimum severity accepted by this transport. |
| `format` | `LogOutputFormat \| LogFormatter` | No | `undefined` | Output format override (`"pretty"`, `"json"`, or custom `LogFormatter`). Uses the logger's default formatter when omitted. |
| `closeStreamOnClose` | `boolean` | No | `false` | When `true`, `close()` ends the underlying stream and waits for completion, `close`, or `error`. |

### `StreamTransport` (class)

Implements `LogTransport`. Uses a type-only import of `Writable` from `node:stream` (zero runtime `node:*` imports).

```ts
new StreamTransport(options: StreamTransportOptions)
```

#### Properties

| Property | Type | Readonly | Description |
| --- | --- | --- | --- |
| `name` | `string` | Yes | Resolved transport name (`options.name ?? "stream"`). |
| `minLevel` | `LogLevelWithSilent \| undefined` | Yes | Optional per-transport level threshold (only assigned when `options.minLevel !== undefined`). |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | Yes | Optional format override (only assigned when `options.format !== undefined`). |

#### Methods

| Method | Signature | Return Type | Description |
| --- | --- | --- | --- |
| `write` | `write(_record: LogRecord, formatted: string): void` | `void` | Appends `\n` if missing and calls `this.stream.write(line)`. Ignores `record` metadata. |
| `close` | `async close(): Promise<void>` | `Promise<void>` | No-op when `closeStreamOnClose` is `false`, `stream.end` is not a function, `stream.destroyed` is truthy, or `stream.writableEnded` is truthy. Otherwise attaches `once("error")` and `once("close")` listeners (if available), calls `stream.end(() => finish())`, cleans up listeners on the first settlement, and resolves or rejects exactly once. |

#### Thrown / Propagated Errors

- `write()` propagates any synchronous error thrown by `stream.write(line)` (captured by `CoLogger` via `onTransportError`).
- `close()` rejects if the stream emits an `"error"` event before closing/finishing, or if `stream.end(...)` throws synchronously (captured by `CoLogger` via `Promise.allSettled` and forwarded to `onTransportError`).

> **Note:** `StreamTransport` does not implement `flush()` and does not apply backpressure buffering. If the underlying `Writable` returns `false` from `write()`, backpressure handling remains the caller's or stream's responsibility.

---

## Examples

### 1. Quick Start — Split `stdout` and `stderr` in Production

```ts
import { createLogger } from '@co-company/logger';
import { ConsoleTransport } from '@co-company/logger/transports';

const log = createLogger({
  service: 'orders-api',
  environment: 'production',
  level: 'info',
  transports: [
    new ConsoleTransport({
      format: 'json',
      // Default is true: `error` and `fatal` go to process.stderr, lower levels to process.stdout
      stderrForErrors: true,
    }),
  ],
});

log.info('Order accepted', {
  orderId: 'ord_9012',
  receivedAt: Temporal.Now.instant().toString(),
});

log.error('Payment authorization failed', {
  orderId: 'ord_9012',
  gatewayCode: 'insufficient_funds',
});
```

### 2. Dual Console Output — Pretty Logs for Humans, JSON Errors to `stderr`

Route all `info+` logs as readable output to `stdout` while simultaneously mirroring `error` and `fatal` records as structured JSON to a dedicated file or stream via `StreamTransport`:

```ts
import { createWriteStream } from 'node:fs';
import { createLogger } from '@co-company/logger';
import { ConsoleTransport, StreamTransport } from '@co-company/logger/transports';

const errorFileStream = createWriteStream('./logs/orders-errors.ndjson', { flags: 'a' });

const log = createLogger({
  service: 'orders-api',
  level: 'debug',
  transports: [
    new ConsoleTransport({
      name: 'dev-stdout',
      format: 'pretty',
      stderrForErrors: false, // keep dev terminal output unified on stdout
    }),
    new StreamTransport({
      name: 'error-ndjson-stream',
      stream: errorFileStream,
      minLevel: 'error',
      format: 'json',
      closeStreamOnClose: true,
    }),
  ],
});

log.debug('Cache lookup hit', { key: 'pricing:us-east' });
log.error(new Error('Upstream timeout'), 'Inventory check failed');

// Gracefully closes `errorFileStream` because `closeStreamOnClose` is true
process.once('SIGTERM', async () => {
  await log.close();
});
```

### 3. Custom `LogFormatter` and Stream Error Handling

Pass a custom `LogFormatter` object and handle transport write/close failures through `onTransportError`:

```ts
import { PassThrough } from 'node:stream';
import { createLogger, type LogFormatter } from '@co-company/logger';
import { StreamTransport } from '@co-company/logger/transports';

const compactFormatter: LogFormatter = {
  format(record) {
    const ts = record.timestamp.toZonedDateTimeISO('UTC').toPlainTime().toString({
      smallestUnit: 'second',
    });
    return `[${ts}] ${record.severity} ${record.module ?? 'app'}: ${record.message}`;
  },
};

const sink = new PassThrough();
const failures: Array<{ transport: string; message: string }> = [];

const log = createLogger({
  service: 'billing-worker',
  module: 'invoices',
  onTransportError(error, transportName) {
    failures.push({
      transport: transportName,
      message: error instanceof Error ? error.message : String(error),
    });
  },
  transports: [
    new StreamTransport({
      name: 'audit-pipe',
      stream: sink,
      format: compactFormatter,
      closeStreamOnClose: true,
    }),
  ],
});

sink.on('data', (chunk: Buffer) => {
  process.stdout.write(`PIPE -> ${chunk.toString('utf8')}`);
});

log.info('Batch started', {
  billingDate: Temporal.Now.plainDateISO('UTC').toString(),
});

// Closing twice is safe: the second call sees `stream.writableEnded === true` and returns immediately
await log.close();
await log.close();
```

### 4. Unit Testing with Injected `stdout` / `stderr` Writers

Avoid monkey-patching `process.stdout` or `process.stderr` in tests by passing custom writers:

```ts
import { createLogger } from '@co-company/logger';
import { ConsoleTransport } from '@co-company/logger/transports';

const stdoutChunks: string[] = [];
const stderrChunks: string[] = [];

const log = createLogger({
  service: 'auth-api',
  format: 'json',
  clock: () => Temporal.Instant.from('2026-12-31T18:00:00Z'),
  transports: [
    new ConsoleTransport({
      name: 'test-console',
      stdout: { write: (chunk) => stdoutChunks.push(chunk) },
      stderr: { write: (chunk) => stderrChunks.push(chunk) },
    }),
  ],
});

log.warn('Token nearing expiration', { userId: 'usr_42' });
log.fatal('Signing key missing');

// stdoutChunks has 1 NDJSON line ending with "\n"
// stderrChunks has 1 NDJSON line ending with "\n"
```

---

## See Also

- [`FileTransport` & `RotatingFileTransport`](./file.md) — synchronous file logging and size-based rotation
- [`MemoryTransport`, `CallbackTransport` & `BrowserConsoleTransport`](./memory-callback-browser.md) — in-memory test capture, external sinks, and browser DevTools output
