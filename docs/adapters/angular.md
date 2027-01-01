> **Language:** **English** | [Español](./angular.es.md) · [Package README](../../README.md)

# `@co-company/logger/angular`

Lightweight Angular (`>=22.0.0 <24.0.0`) dependency injection (DI) adapter built on top of `@co-company/logger/browser`. It has **zero `node:*` imports**, **zero runtime dependencies**, and **zero hard runtime coupling to `@angular/core`**.

```ts
import {
  CO_LOGGER_TOKEN,
  createAngularLogger,
  provideCoLogger,
  browserLogger,
  logger,
  BrowserConsoleTransport,
  CallbackTransport,
  MemoryTransport,
  configureBrowserLogger,
  configureDefaultBrowserLogger,
  createBrowserLogger,
  createLogInterceptor,
  getBrowserLogger,
  getDefaultBrowserLogger,
  isBrowserLoggerConfigured,
  resetBrowserLogger,
  resetDefaultBrowserLogger,
  silenceBrowserLogger,
  silenceDefaultBrowserLogger,
  type AngularLoggerOptions,
  type AngularValueProvider,
  type BrowserLoggerConfig,
  type LogInterceptor,
  type LogInterceptorDisposer,
  type LogInterceptorMatcher,
  type Logger,
} from '@co-company/logger/angular';
```

> **Alias subpath:** Also exported as `@co-company/logger/adapters/angular`.

---

## Overview & When to Use It

`@co-company/logger/angular` provides a structural Angular `ValueProvider` (`AngularValueProvider<Logger>`), an injection token (`CO_LOGGER_TOKEN`), and a browser-safe factory (`createAngularLogger`) alongside all essential re-exports from `@co-company/logger/browser`.

Use this adapter when you want to:

- Register a structured, secret-redacting, TC39 `Temporal`-native logger in Angular standalone applications (`bootstrapApplication`).
- Share or reuse a pre-configured `browserLogger` instance across feature modules, services, guards, and HTTP interceptors.
- Avoid bundling Node.js built-ins or pulling `@angular/core` into the logger's runtime graph.
- Support SSR, zoneless change detection, and Web Workers safely without touching `Zone.js` or `node:*`.

> **Note:** This subpath exposes DI utilities and browser logger re-exports only — it does **not** ship UI components, directives, pipes, form controls, or `--co-*` CSS custom properties.

### Peer Dependency

| Package | Version Range | Optional |
| --- | --- | --- |
| `@angular/core` | `>=22.0.0 <24.0.0` | Yes |

---

## API Reference

### Direct Exports

#### Constants

| Symbol | Type | Value | Description |
| --- | --- | --- | --- |
| `CO_LOGGER_TOKEN` | `symbol` | `Symbol.for('@co-company/logger/angular')` | Global symbol key compatible with Angular DI providers (`provideCoLogger`) and `inject(CO_LOGGER_TOKEN)`. Distinct from the NestJS adapter's `Symbol.for('@co-company/logger')`. |

#### Interfaces

##### `AngularValueProvider<T>`

Structural equivalent of Angular's `ValueProvider`, allowing `provideCoLogger(...)` to be passed directly inside `bootstrapApplication(App, { providers: [provideCoLogger(...)] })` without requiring `@angular/core` at bundle time.

| Property | Type | Required | Description |
| --- | --- | --- | --- |
| `provide` | `symbol` | Yes | DI token symbol (`CO_LOGGER_TOKEN`). |
| `useValue` | `T` | Yes | Value bound to the token (`Logger` instance). |

##### `AngularLoggerOptions`

Extends `BrowserLoggerConfig` (which is `Omit<LoggerConfig, 'includeHostMetadata'> & { readonly sink?: BrowserConsoleSink; readonly passStructuredMeta?: boolean }`).

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `instance` | `Logger` | `undefined` | Reuse an existing pre-configured `Logger` instance instead of creating a new one. Takes precedence over all other options. |
| `service` | `string` | `'angular-app'` | Logical service name included in log records when creating a new logger. |
| `level` | `LogLevelWithSilent` | `ENVIRONMENT_PRESETS[environment].level` (`'debug'` for `'development'`) | Minimum log severity (`'trace' \| 'debug' \| 'info' \| 'warn' \| 'error' \| 'fatal' \| 'silent'`). |
| `environment` | `LogEnvironment` | `'development'` | Target environment preset (`'development' \| 'test' \| 'staging' \| 'production'`). |
| `format` | `LogOutputFormat \| LogFormatter` | `prettyFormatter` | Output format (`'pretty' \| 'json'`) or custom `LogFormatter`. |
| `jsonPreset` | `JsonSchemaPreset` | `'standard'` | JSON schema preset (`'standard' \| 'gcp' \| 'otel'`). |
| `project` | `string` | `undefined` | Project identifier attached to every record. |
| `module` | `string` | `undefined` | Module identifier attached to every record. |
| `version` | `string` | `undefined` | Application version attached to every record. |
| `defaultContext` | `LogMeta` | `undefined` | Default structured bindings merged into every record. |
| `colors` | `ColorMode` | `false` | ANSI color mode for the pretty formatter. |
| `timestamp` | `TimestampFormat` | `'iso'` when `format === 'json'`, otherwise `'time'` | Timestamp format or `(instant: Temporal.Instant) => string` function. |
| `transports` | `readonly LogTransport[]` | `[new BrowserConsoleTransport({ sink, passStructuredMeta })]` | Transports receiving formatted records. Falls back to `BrowserConsoleTransport` when omitted or empty. |
| `interceptors` | `readonly LogInterceptor[]` | `[]` | Ordered list of log interceptors run before formatting and dispatch. |
| `redaction` | `RedactionOptions` | Default secret redaction enabled | Configures key/value/URL/string/email/control-char redaction. |
| `serialization` | `SerializationOptions` | Resolved with `envPreset.includeStack` | Controls depth, array/string truncation, and error serialization. |
| `contextStore` | `ContextStoreReader \| false` | `undefined` | Optional context reader. Passing `false` disables context lookup. |
| `clock` | `() => Temporal.Instant` | `() => Temporal.Now.instant()` | Clock source used to stamp records. |
| `onTransportError` | `(error: unknown, transportName: string) => void` | `() => undefined` | Callback invoked if a transport throws during `write()`. |
| `sink` | `BrowserConsoleSink` | `globalThis.console` | Convenience custom console sink for the default `BrowserConsoleTransport`. |
| `passStructuredMeta` | `boolean` | `false` | Passes structured `context` and `error` objects as secondary DevTools arguments. |

#### Functions

| Signature | Parameters & Defaults | Returns | Thrown Errors | Description |
| --- | --- | --- | --- | --- |
| `createAngularLogger(options?: AngularLoggerOptions): Logger` | `options = {}` | `Logger` | None | Creates or returns a browser-safe `Logger` tailored for Angular apps. Resolution order: (1) if `options.instance` is provided, returns it verbatim; (2) if `options` has zero own keys (`Object.keys(options).length === 0`) and `isBrowserLoggerConfigured()` is `true`, returns the shared `browserLogger`; (3) otherwise calls `createBrowserLogger({ service: 'angular-app', ...options })`. |
| `provideCoLogger(options?: AngularLoggerOptions): readonly [AngularValueProvider<Logger>]` | `options = {}` | `readonly [AngularValueProvider<Logger>]` | None | Calls `createAngularLogger(options)` and returns a readonly single-element tuple `[{ provide: CO_LOGGER_TOKEN, useValue: logger }]` suitable for Angular's `providers` array. |

> **Subtle behavior with `options.instance` vs `{}`:** If you pass `{ instance: undefined }`, `Object.keys(options).length` is `1` (not `0`), so `createAngularLogger` will bypass the shared `browserLogger` fallback and create a new logger with `service: 'angular-app'`. Omit the property entirely when relying on the pre-configured global `browserLogger`.

---

### Re-Exports from `@co-company/logger/browser`

#### Singleton Facades & Configuration Functions

| Symbol | Kind | Signature / Type | Description |
| --- | --- | --- | --- |
| `browserLogger` | `const` | `Logger` | Stable global browser logger proxy delegating to `getDefaultBrowserLogger()`. |
| `logger` | `const` | `Logger` | Alias of `browserLogger`. |
| `createBrowserLogger` | `function` | `(config?: BrowserLoggerConfig) => Logger` | Creates an isolated browser-safe logger instance. |
| `configureDefaultBrowserLogger` | `function` | `(config: BrowserLoggerConfig \| Logger) => Logger` | Configures or replaces the shared browser logger instance and marks it as configured (`isBrowserLoggerConfigured() === true`). |
| `configureBrowserLogger` | `const` | Alias of `configureDefaultBrowserLogger` | Convenience alias. |
| `getDefaultBrowserLogger` | `function` | `() => Logger` | Returns the shared browser logger; lazily initializes with `{ level: 'warn' }` if not yet configured. |
| `getBrowserLogger` | `const` | Alias of `getDefaultBrowserLogger` | Convenience alias. |
| `isBrowserLoggerConfigured` | `function` | `() => boolean` | Returns `true` if `configureBrowserLogger` / `configureDefaultBrowserLogger` has been called since startup or the last reset. |
| `resetDefaultBrowserLogger` | `function` | `() => void` | Clears the shared browser logger instance and resets `isBrowserLoggerConfigured()` to `false` (useful in tests). |
| `resetBrowserLogger` | `const` | Alias of `resetDefaultBrowserLogger` | Convenience alias. |
| `silenceDefaultBrowserLogger` | `function` | `() => void` | Immediately calls `getDefaultBrowserLogger().silence()`. |
| `silenceBrowserLogger` | `const` | Alias of `silenceDefaultBrowserLogger` | Convenience alias. |
| `createLogInterceptor` | `function` | `(onLog: (record: LogRecord) => LogRecord \| false \| void, options?: CustomLogInterceptorOptions) => LogInterceptor` | Helper factory to build typed `LogInterceptor` objects with optional `name` and `match`. |

#### Transports

| Class | Constructor Options & Defaults | Description |
| --- | --- | --- |
| `BrowserConsoleTransport` | `name = 'browser-console'`, `minLevel?`, `format?`, `passStructuredMeta = false`, `sink = globalThis.console` | Routes `trace`/`debug` to `sink.debug`, `info` to `sink.info`, `warn` to `sink.warn`, and `error`/`fatal` to `sink.error` (each falling back to `sink.log`). |
| `CallbackTransport` | `onLog` (required), `name = 'callback'`, `minLevel?`, `format?`, `onFlush?`, `onClose?` | Forwards log records to external telemetry/observability collectors (Sentry, Datadog, Loki, OpenTelemetry, `sendBeacon`, HTTP endpoints). |
| `MemoryTransport` | `name = 'memory'`, `minLevel?`, `format?`, `maxEntries = 1000` | In-memory ring buffer exposing `.entries`, `.records`, `.lines`, and `.clear()`. Ideal for unit tests and in-app diagnostic panels. |

#### Re-Exported Types

| Type | Kind | Definition Summary |
| --- | --- | --- |
| `BrowserLoggerConfig` | `type` | `Omit<LoggerConfig, 'includeHostMetadata'> & { readonly sink?: BrowserConsoleSink; readonly passStructuredMeta?: boolean }` |
| `LogInterceptor` | `interface` | `{ readonly name?: string; readonly match?: LogInterceptorMatcher; onLog(record: LogRecord): LogRecord \| false \| void }` |
| `LogInterceptorDisposer` | `type` | `() => void` |
| `LogInterceptorMatcher` | `type` | `readonly LogLevel[] \| { readonly levels?: readonly LogLevel[]; readonly modules?: readonly string[]; readonly services?: readonly string[] } \| ((record: LogRecord) => boolean)` |
| `Logger` | `interface` | Full logger contract (`level`, `service`, `module`, `environment`, `isLevelEnabled`, `setLevel`, `setTransports`, `silence`, `use`, `removeInterceptor`, `getInterceptors`, `trace`, `debug`, `info`, `warn`, `error`, `fatal`, `child`, `flush`, `close`). |

---

## Usage Examples

### 1. Quick Start — Standalone Angular Bootstrap & `inject()`

```ts
// main.ts
import { bootstrapApplication } from '@angular/platform-browser';
import { provideCoLogger } from '@co-company/logger/angular';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, {
  providers: [
    ...provideCoLogger({
      project: 'customer-portal',
      service: 'web-app',
      version: '3.4.0',
      environment: 'production',
      level: 'info',
      format: 'json',
      passStructuredMeta: false,
    }),
  ],
}).catch((err: unknown) => {
  console.error('Angular bootstrap failed', err);
});
```

```ts
// billing.service.ts
import { Injectable, inject } from '@angular/core';
import { CO_LOGGER_TOKEN, type Logger } from '@co-company/logger/angular';

@Injectable({ providedIn: 'root' })
export class BillingService {
  private readonly log: Logger = inject(CO_LOGGER_TOKEN).child({ module: 'billing' });

  async submitPayment(invoiceId: string, amountCents: number): Promise<void> {
    const startedAt = Temporal.Now.instant();
    this.log.info('Submitting payment', { invoiceId, amountCents });

    try {
      // Perform payment request...
      const elapsedMs = Number(Temporal.Now.instant().epochNanoseconds - startedAt.epochNanoseconds) / 1_000_000;
      this.log.info('Payment accepted', { invoiceId, elapsedMs: Math.round(elapsedMs * 100) / 100 });
    } catch (err) {
      this.log.error('Payment failed', { invoiceId, err });
      throw err;
    }
  }
}
```

### 2. Reusing a Pre-Configured Global Browser Logger Across Files

Configure once before Angular bootstraps so non-DI utilities and Angular services share the exact same logger instance and interceptors.

```ts
// logger-setup.ts
import {
  CallbackTransport,
  configureBrowserLogger,
  createLogInterceptor,
} from '@co-company/logger/angular';

export function initAppLogger(): void {
  const telemetryTransport = new CallbackTransport({
    name: 'telemetry-beacon',
    minLevel: 'warn',
    onLog: (record, formatted) => {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        navigator.sendBeacon('/api/client-logs', formatted);
      }
      void record;
    },
  });

  const dropNoisyHeartbeat = createLogInterceptor(
    (record) => (record.message.includes('heartbeat') ? false : undefined),
    { name: 'drop-heartbeat', match: ['debug', 'info'] },
  );

  configureBrowserLogger({
    project: 'workspace-ui',
    service: 'angular-shell',
    environment: 'staging',
    level: 'debug',
    transports: [telemetryTransport],
    interceptors: [dropNoisyHeartbeat],
  });
}
```

```ts
// app.config.ts
import type { ApplicationConfig } from '@angular/core';
import { provideCoLogger } from '@co-company/logger/angular';
import { initAppLogger } from './logger-setup';

initAppLogger();

export const appConfig: ApplicationConfig = {
  providers: [
    // Calling with no arguments automatically reuses the configured browserLogger
    ...provideCoLogger(),
  ],
};
```

### 3. Passing an Existing `Logger` Instance & Customizing Error Handling

```ts
import {
  BrowserConsoleTransport,
  createAngularLogger,
  createBrowserLogger,
  provideCoLogger,
} from '@co-company/logger/angular';

const customInstance = createBrowserLogger({
  service: 'checkout-mfe',
  environment: 'development',
  level: 'debug',
  passStructuredMeta: true,
  timestamp: (instant: Temporal.Instant) =>
    instant.toZonedDateTimeISO('America/Bogota').toPlainTime().toString({ fractionalSecondDigits: 3 }),
  transports: [new BrowserConsoleTransport({ passStructuredMeta: true })],
  onTransportError: (error, transportName) => {
    // Handle transport failures without crashing the Angular app
    globalThis.console?.warn(`Transport "${transportName}" failed`, error);
  },
});

// createAngularLogger returns customInstance unchanged when options.instance is set
export const checkoutLogger = createAngularLogger({ instance: customInstance });

export const checkoutProviders = provideCoLogger({ instance: checkoutLogger });
```

### 4. Unit Testing with `MemoryTransport` & `resetBrowserLogger()`

```ts
import { afterEach, describe, expect, it } from 'vitest';
import {
  CO_LOGGER_TOKEN,
  MemoryTransport,
  createBrowserLogger,
  provideCoLogger,
  resetBrowserLogger,
  silenceBrowserLogger,
} from '@co-company/logger/angular';

describe('OrderService logging', () => {
  afterEach(() => {
    resetBrowserLogger();
  });

  it('captures structured logs in memory without touching console', () => {
    const memory = new MemoryTransport({ maxEntries: 50 });
    const testLogger = createBrowserLogger({
      service: 'order-spec',
      environment: 'test',
      level: 'info',
      clock: () => Temporal.Instant.from('2026-12-31T18:00:00Z'),
      transports: [memory],
    });

    const [provider] = provideCoLogger({ instance: testLogger });
    expect(provider.provide).toBe(CO_LOGGER_TOKEN);

    provider.useValue.info('Order queued', { orderId: 'ord_42' });

    expect(memory.records).toHaveLength(1);
    expect(memory.records[0]?.message).toBe('Order queued');
    expect(memory.records[0]?.timestamp.toString()).toBe('2026-12-31T18:00:00Z');
  });

  it('silences the shared logger cleanly', () => {
    silenceBrowserLogger();
  });
});
```

### 5. SSR & Zoneless Compatibility Notes

- **Zoneless Angular (`provideZonelessChangeDetection()`):** `@co-company/logger/angular` never schedules timers, promises, or `Zone.js` tasks; all logging calls are synchronous unless a custom `CallbackTransport` performs async work.
- **Angular SSR / Hydration:** No `node:*` modules are imported and no DOM globals are accessed at module evaluation time. `BrowserConsoleTransport` defaults its sink to `globalThis.console`, which exists in both Node.js SSR runtimes and browsers. Guard browser-only APIs like `navigator.sendBeacon` inside custom `CallbackTransport` callbacks.
- **Safe `CO_LOGGER_TOKEN` usage with `provideCoLogger`:** Because `provideCoLogger` returns a `readonly [AngularValueProvider<Logger>]` tuple, spread it inside `providers: [...provideCoLogger(...)]` (or pass it directly in Angular `>=22`, which accepts nested provider arrays).

---

## See Also

- [Package README](../../README.md)
- [Architecture Overview](../ARCHITECTURE.md)
