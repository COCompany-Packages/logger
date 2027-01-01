> **Language:** **English** | [Español](./file.es.md) · [Package README](../../README.md)

# File & Rotating File Transports

```ts
import {
  FileTransport,
  RotatingFileTransport,
  type FileTransportOptions,
  type RotatingFileTransportOptions,
} from '@co-company/logger/transports';
```

> Both classes are also re-exported from the root `@co-company/logger` entrypoint.

## Overview & When to Use

`FileTransport` and `RotatingFileTransport` append UTF-8 log lines directly to disk using synchronous Node.js `node:fs` APIs:

| Transport | Best For | Default `name` | Default `format` | Rotation |
| --- | --- | --- | --- | --- |
| `FileTransport` | Short-lived scripts, CLI tools, externally rotated logs (e.g., `logrotate`) | `"file"` | `"json"` | None |
| `RotatingFileTransport` | Long-running Node.js services that need built-in size-based file rotation | `"rotating-file"` | `"json"` | `app.log` → `app.log.1` → `app.log.2` ... |

- **Use `FileTransport`** when an external tool manages log retention or you want guaranteed synchronous appends without rotation overhead.
- **Use `RotatingFileTransport`** when the service itself should cap active log file size and keep a fixed number of numbered archives (`<filePath>.1` through `<filePath>.<maxFiles>`).
- **Node.js only:** Both classes import `node:fs` (`appendFileSync`, `existsSync`, `mkdirSync`, `renameSync`, `statSync`, `unlinkSync`) and `node:path` (`dirname`), and `RotatingFileTransport` uses `Buffer.byteLength`. They are **not** compatible with browsers and are not re-exported from `@co-company/logger/browser`.

> **Performance & Durability Note:** All filesystem operations are synchronous (`appendFileSync`, `statSync`, `renameSync`, `unlinkSync`, `mkdirSync`). This prevents losing recent lines during abrupt exits, but on high-throughput hot paths you may prefer [`StreamTransport`](./console-and-stream.md) with an async buffered writable stream or dedicated log shipper.

---

## API Reference

### `FileTransportOptions` (interface)

Configuration object passed to `new FileTransport(options)`.

| Option | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"file"` | Transport identifier used in `onTransportError` diagnostics. |
| `filePath` | `string` | **Yes** | — | Destination file path (UTF-8 appended). |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Minimum severity accepted by this transport. |
| `format` | `LogOutputFormat \| LogFormatter` | No | `"json"` | Output format override. Unlike `ConsoleTransport`, defaults to `"json"` even if the logger uses `"pretty"`. |
| `ensureDirectory` | `boolean` | No | `true` | When `true`, creates missing parent directories recursively (`mkdirSync(dir, { recursive: true })`) before each write. |

### `FileTransport` (class)

Implements `LogTransport`.

```ts
new FileTransport(options: FileTransportOptions)
```

#### Properties

| Property | Type | Visibility / Readonly | Description |
| --- | --- | --- | --- |
| `name` | `string` | Public, readonly | Resolved transport name (`options.name ?? "file"`). |
| `minLevel` | `LogLevelWithSilent \| undefined` | Public, readonly | Optional per-transport level threshold (only assigned when `options.minLevel !== undefined`). |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | Public, readonly | Output format (`options.format ?? "json"`). |
| `filePath` | `string` | Protected, readonly | Target log file path accessible to subclasses. |

#### Methods

| Method | Signature | Visibility | Return Type | Description |
| --- | --- | --- | --- | --- |
| `prepareDirectory` | `protected prepareDirectory(): void` | Protected | `void` | If `ensureDirectory` is `true` and `dirname(this.filePath)` does not exist, creates it with `mkdirSync(dir, { recursive: true })`. |
| `write` | `write(_record: LogRecord, formatted: string): void` | Public | `void` | Calls `prepareDirectory()`, appends `\n` if missing, and writes the line with `appendFileSync(this.filePath, line, "utf8")`. |

#### Thrown / Propagated Errors

- Filesystem errors from `mkdirSync` or `appendFileSync` (for example `ENOENT` when `ensureDirectory: false` and the parent directory is missing, `EACCES`, `ENOSPC`, or `EISDIR`) propagate directly when called standalone, or are caught by `CoLogger` and forwarded to `onTransportError(error, transport.name)`.

---

### `RotatingFileTransportOptions` (interface)

Extends [`FileTransportOptions`](#filetransportoptions-interface).

| Option | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"rotating-file"` | Transport identifier used in `onTransportError` diagnostics. |
| `filePath` | `string` | **Yes** | — | Active log file path. Rotated archives use `<filePath>.1`, `<filePath>.2`, …, `<filePath>.<maxFiles>`. |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Minimum severity accepted by this transport. |
| `format` | `LogOutputFormat \| LogFormatter` | No | `"json"` | Output format inherited from `FileTransport`. |
| `ensureDirectory` | `boolean` | No | `true` | Ensures parent directories exist before rotating/writing. |
| `maxSizeBytes` | `number` | No | `10485760` (10 MiB) | Maximum file size in bytes before rotation. Must be finite and `> 0`; floored via `Math.floor()`. Invalid values (non-finite, `<= 0`, `undefined`) silently fall back to `10 * 1024 * 1024`. |
| `maxFiles` | `number` | No | `5` | Number of rotated archive files to retain. Must be finite; normalized via `Math.max(1, Math.floor(maxFiles))`. Non-finite or `undefined` values fall back to `5`. |

### `RotatingFileTransport` (class)

Extends `FileTransport` and implements size-based rotation.

```ts
new RotatingFileTransport(options: RotatingFileTransportOptions)
```

#### Rotation Algorithm

On every `write(_record, formatted)` call:

1. Calls `this.prepareDirectory()`.
2. Appends `\n` to `formatted` if missing.
3. Computes `incomingBytes = Buffer.byteLength(line, "utf8")`.
4. Checks whether `this.filePath` exists and reads `currentSize = statSync(this.filePath).size`.
5. If `currentSize + incomingBytes > this.maxSizeBytes`:
   - Deletes `<filePath>.<maxFiles>` if it exists (`unlinkSync`).
   - Shifts existing archives upward from `i = maxFiles - 1` down to `1`: renames `<filePath>.<i>` → `<filePath>.<i + 1>` when present (`renameSync`).
   - Renames `<filePath>` → `<filePath>.1`.
6. Appends `line` to `<filePath>` using `appendFileSync(this.filePath, line, "utf8")`.

> **Edge Case:** If `<filePath>` does not exist yet when an incoming single line exceeds `maxSizeBytes`, rotation is skipped and the line is written to `<filePath>`. On the next write, `currentSize + incomingBytes > maxSizeBytes` triggers rotation, moving that oversized line to `<filePath>.1`.

#### Methods

| Method | Signature | Return Type | Description |
| --- | --- | --- | --- |
| `write` | `override write(_record: LogRecord, formatted: string): void` | `void` | Ensures directory exists, appends `\n` if missing, rotates archives if `currentSize + incomingBytes > maxSizeBytes`, then appends UTF-8 bytes to `filePath`. |

#### Thrown / Propagated Errors

- Filesystem errors from `mkdirSync`, `statSync`, `unlinkSync`, `renameSync`, or `appendFileSync` (e.g., permission errors, locked files on Windows, missing parent directory when `ensureDirectory: false`, or disk full) propagate when called standalone, or are caught by `CoLogger` and passed to `onTransportError(error, transport.name)`.
- `RotatingFileTransport` is not designed for concurrent multi-process writes to the same file path; two processes rotating simultaneously can race on `renameSync` / `unlinkSync`.

---

## Examples

### 1. Quick Start — Append JSON Lines to a File

```ts
import { join } from 'node:path';
import { createLogger } from '@co-company/logger';
import { FileTransport } from '@co-company/logger/transports';

const log = createLogger({
  service: 'payments-api',
  level: 'info',
  transports: [
    new FileTransport({
      filePath: join(process.cwd(), 'logs', 'payments.ndjson'),
      // format defaults to 'json' and ensureDirectory defaults to true
    }),
  ],
});

log.info('Charge settled', {
  chargeId: 'ch_8821',
  settledOn: Temporal.Now.plainDateISO('UTC').toString(),
});
```

### 2. Size-Based Rotation with Retention Limit

Keep an active log file capped at 5 MiB with up to 7 numbered archives (`app.log.1` through `app.log.7`):

```ts
import { join } from 'node:path';
import { createLogger } from '@co-company/logger';
import { ConsoleTransport, RotatingFileTransport } from '@co-company/logger/transports';

const log = createLogger({
  service: 'worker-sync',
  environment: 'production',
  level: 'info',
  transports: [
    new ConsoleTransport({ minLevel: 'warn', format: 'pretty' }),
    new RotatingFileTransport({
      name: 'sync-rotating-log',
      filePath: join('/var/log/co-company', 'worker-sync.log'),
      maxSizeBytes: 5 * 1024 * 1024, // 5 MiB
      maxFiles: 7,                   // keeps .1 .. .7
      format: 'json',
    }),
  ],
});

log.info('Sync cycle completed', {
  recordsProcessed: 420,
  completedAt: Temporal.Now.instant().toString(),
});
```

### 3. Strict Directory Mode & Handling Filesystem Errors

Disable automatic directory creation and surface `ENOENT` or permission errors cleanly via `onTransportError`:

```ts
import { createLogger } from '@co-company/logger';
import { FileTransport } from '@co-company/logger/transports';

const log = createLogger({
  service: 'audit-cli',
  onTransportError(error, transportName) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'UNKNOWN';
    process.stderr.write(`Failed to write via ${transportName} (${code})\n`);
  },
  transports: [
    new FileTransport({
      name: 'audit-file',
      filePath: '/non-existent-dir/audit.log',
      ensureDirectory: false,
      format: 'json',
    }),
  ],
});

log.warn('Manual override applied', {
  operatorId: 'op_19',
  timestamp: Temporal.Now.zonedDateTimeISO('UTC').toString(),
});
```

### 4. Subclassing `FileTransport` for Date-Partitioned Output

Because `filePath` and `prepareDirectory()` are `protected`, you can extend `FileTransport` when you need custom behavior around directory setup while reusing base helpers:

```ts
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { createLogger, type LogRecord } from '@co-company/logger';
import { FileTransport, type FileTransportOptions } from '@co-company/logger/transports';

class DailySnapshotFileTransport extends FileTransport {
  constructor(baseDir: string, options: Omit<FileTransportOptions, 'filePath'> = {}) {
    const today = Temporal.Now.plainDateISO('UTC').toString(); // e.g., 2026-12-31
    super({
      ...options,
      name: options.name ?? 'daily-file',
      filePath: join(baseDir, `service-${today}.ndjson`),
    });
  }

  override write(_record: LogRecord, formatted: string): void {
    this.prepareDirectory();
    const line = formatted.endsWith('\n') ? formatted : `${formatted}\n`;
    appendFileSync(this.filePath, line, 'utf8');
  }
}

const log = createLogger({
  service: 'reports-job',
  transports: [new DailySnapshotFileTransport('./logs')],
});

log.info('Daily report generated');
```

---

## See Also

- [`ConsoleTransport` & `StreamTransport`](./console-and-stream.md) — stdout/stderr splitting and custom `Writable` streams
- [`MemoryTransport`, `CallbackTransport` & `BrowserConsoleTransport`](./memory-callback-browser.md) — in-memory test capture, external sinks, and browser DevTools output
