> **Language:** **English** | [Español](./nestjs.es.md) · [Package README](../../README.md)

# `@co-company/logger/nestjs`

Zero-dependency NestJS (`>=10.0.0 <12.0.0`) adapter providing a `LoggerService`-compatible class (`NestLoggerAdapter`), a DI token (`CO_LOGGER_TOKEN`), a correlation/HTTP logging middleware factory (`createNestLoggerMiddleware`), and an exception logging helper (`logNestException`) for exception filters.

```ts
import {
  CO_LOGGER_TOKEN,
  NestLoggerAdapter,
  createNestLogger,
  createNestLoggerMiddleware,
  logNestException,
  type NestCallHandlerLike,
  type NestExecutionContextLike,
  type NestHttpRequestLike,
  type NestHttpResponseLike,
  type NestLogLevel,
  type NestLoggerServiceLike,
  type NestMiddlewareOptions,
  type NestObservableLike,
} from '@co-company/logger/nestjs';
```

> **Alias subpath:** Also exported as `@co-company/logger/adapters/nestjs`.

---

## Overview & When to Use It

All NestJS contracts in `@co-company/logger/nestjs` are **structural** (`NestLoggerServiceLike`, `NestHttpRequestLike`, `NestHttpResponseLike`, `NestExecutionContextLike`, `NestObservableLike`, `NestCallHandlerLike`), so this adapter introduces **zero runtime dependency on `@nestjs/common`**.

Use this adapter when you want to:

- Replace NestJS's built-in logger during `NestFactory.create(AppModule, { logger: createNestLogger(...) })` while preserving NestJS context names (`module`), stack traces, and dynamic `setLogLevels()`.
- Inject the `@co-company/logger` instance across NestJS providers via `CO_LOGGER_TOKEN`.
- Bind correlation IDs and log completed HTTP requests with TC39 `Temporal` latency inside `MiddlewareConsumer.apply(...)` (works with both Express-backed and Fastify-backed NestJS apps).
- Log exceptions consistently inside `@Catch()` `ExceptionFilter` classes with class name, handler name, HTTP status, and sanitized URL.

### Peer Dependency

| Package | Version Range | Optional |
| --- | --- | --- |
| `@nestjs/common` | `>=10.0.0 <12.0.0` | Yes |

---

## API Reference

### Constants & Types

| Symbol | Kind | Value / Definition | Description |
| --- | --- | --- | --- |
| `CO_LOGGER_TOKEN` | `const` | `Symbol.for('@co-company/logger')` | Global injection token symbol for registering `@co-company/logger` in NestJS DI containers. Note: distinct from Angular's `Symbol.for('@co-company/logger/angular')`. |
| `NestLogLevel` | `type` | `'log' \| 'error' \| 'warn' \| 'debug' \| 'verbose' \| 'fatal'` | Standard NestJS log level union. |

### Level Mapping (`NestLogLevel` → `LogLevel`)

| NestJS Level | Core `@co-company/logger` Level | Priority Order |
| --- | --- | --- |
| `'verbose'` | `'trace'` | 1 (lowest) |
| `'debug'` | `'debug'` | 2 |
| `'log'` | `'info'` | 3 |
| `'warn'` | `'warn'` | 4 |
| `'error'` | `'error'` | 5 |
| `'fatal'` | `'fatal'` | 6 (highest) |

Calling `setLogLevels([])` sets the underlying logger level to `'silent'`. When non-empty, `setLogLevels(levels)` picks the lowest-priority matching level from `['trace', 'debug', 'info', 'warn', 'error', 'fatal']` (falling back to `'info'`).

---

### Interfaces

#### `NestLoggerServiceLike`

Structural equivalent of `@nestjs/common`'s `LoggerService`.

| Method | Signature | Required |
| --- | --- | --- |
| `log` | `(message: unknown, ...optionalParams: unknown[]) => void` | Yes |
| `error` | `(message: unknown, ...optionalParams: unknown[]) => void` | Yes |
| `warn` | `(message: unknown, ...optionalParams: unknown[]) => void` | Yes |
| `debug` | `(message: unknown, ...optionalParams: unknown[]) => void` | No |
| `verbose` | `(message: unknown, ...optionalParams: unknown[]) => void` | No |
| `fatal` | `(message: unknown, ...optionalParams: unknown[]) => void` | No |
| `setLogLevels` | `(levels: NestLogLevel[]) => void` | No |

#### `NestHttpRequestLike`

| Property | Type | Required | Description |
| --- | --- | --- | --- |
| `method` | `string` | No | HTTP method (defaults to `'GET'` in middleware, `'UNKNOWN'` in `logNestException`). |
| `originalUrl` | `string` | No | Preferred request URL for logging. |
| `url` | `string` | No | Fallback request URL when `originalUrl` is undefined. |
| `headers` | `Readonly<Record<string, string \| string[] \| undefined>>` | No | Lowercased request headers map. |

#### `NestHttpResponseLike`

| Property | Type | Required | Description |
| --- | --- | --- | --- |
| `statusCode` | `number` | No | HTTP response status code (defaults to `200` in middleware). |
| `writableEnded` | `boolean` | No | Used internally by the `finish`/`close` listener to detect aborted responses. |
| `setHeader` | `(name: string, value: string) => unknown` | No | Node/Express-style response header setter. |
| `header` | `(name: string, value: string) => unknown` | No | Fastify-style response header setter. |
| `on` | `(event: 'finish' \| 'close', listener: () => void) => unknown` | No | Event emitter hook for request completion/abort detection. |

> Both `res.setHeader?.(...)` and `res.header?.(...)` are invoked in `createNestLoggerMiddleware`, ensuring compatibility across both Express and Fastify NestJS HTTP adapters.

#### `NestMiddlewareOptions`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `logger` | `Logger \| undefined` | `defaultLogger` (`@co-company/logger`) | Target logger instance. |
| `contextStore` | `LogContextStore` | `defaultLogContext` | `AsyncLocalStorage` store used to bind request context. |
| `correlationHeader` | `string` | `'x-correlation-id'` | Request/response header name for correlation IDs (lowercased internally). |
| `validateUuid` | `boolean` | `false` | When `true`, requires UUID syntax (`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`). When `false`, allows safe characters matching `^[A-Za-z0-9._:/-]{1,128}$`. Note: default is `false` here (unlike Express's `createExpressContextMiddleware`, which defaults to `true`). |
| `extractContext` | `(req: NestHttpRequestLike) => LogContext` | `undefined` | Optional extractor returning extra context fields merged before `correlationId`. Middleware's `correlationId` always takes precedence. |

#### `NestExecutionContextLike`

Structural equivalent of NestJS `ArgumentsHost` / `ExecutionContext`.

| Method | Signature | Required |
| --- | --- | --- |
| `getClass` | `() => { readonly name?: string }` | No |
| `getHandler` | `() => { readonly name?: string }` | No |
| `switchToHttp` | `() => { getRequest<T = NestHttpRequestLike>(): T; getResponse<T = NestHttpResponseLike>(): T }` | Yes |

#### `NestObservableLike<T = unknown>`

Structural RxJS-compatible observable interface for custom NestJS interceptors.

| Method | Signature | Required |
| --- | --- | --- |
| `pipe` | `(...operators: unknown[]) => NestObservableLike<T>` | Yes |
| `subscribe` | `(observer: { next?: (v: T) => void; error?: (e: unknown) => void; complete?: () => void }) => unknown` | No |

#### `NestCallHandlerLike<T = unknown>`

Structural equivalent of NestJS `CallHandler`.

| Method | Signature | Required |
| --- | --- | --- |
| `handle` | `() => NestObservableLike<T>` | Yes |

---

### Classes

#### `NestLoggerAdapter implements NestLoggerServiceLike`

```ts
constructor(logger: Logger = defaultLogger)
```

| Method | Maps To | Description |
| --- | --- | --- |
| `log(message, ...optionalParams)` | `info` | Dispatches standard NestJS log message with optional metadata and trailing module context string. |
| `warn(message, ...optionalParams)` | `warn` | Dispatches warning log. |
| `debug(message, ...optionalParams)` | `debug` | Dispatches debug log. |
| `verbose(message, ...optionalParams)` | `trace` | Dispatches trace log. |
| `fatal(message, ...optionalParams)` | `fatal` | Dispatches fatal error log using error/stack extraction heuristics. |
| `error(message, ...optionalParams)` | `error` | Dispatches error log using error/stack extraction heuristics. |
| `setLogLevels(levels)` | `logger.setLevel(...)` | Maps NestJS levels to the lowest-priority core level, or `'silent'` when `levels` is empty. |

**Message formatting:** Strings are logged as-is; `Error` instances use `message.message || message.name`; all other values use `JSON.stringify(message)` with a fallback to `String(message)` (e.g., on circular structures or `BigInt` values).

**Context & metadata extraction (`log`, `warn`, `debug`, `verbose`):**
- If the last optional parameter is a non-empty trimmed string, it creates a child logger via `logger.child({ module: contextName })`.
- Remaining items: `Error` instances populate `meta.err`; non-array plain objects merge into `meta`; any other defined primitive/array values are collected into `meta.args`.

**Error & stack extraction (`error`, `fatal`):**
- When `1` optional param is passed:
  - String containing both `'\n'` and `'at '` → treated as a stack trace (wrapped in a synthetic `Error` under `payload.err`).
  - Any other string → treated as `contextName` (`logger.child({ module: contextName })`).
  - `Error` instance → stored under `payload.err`.
  - Non-null object → merged into `extraMeta`.
- When `2+` optional params are passed:
  - If the last param is a string → treated as `contextName`.
  - Preceding params populate the first `Error` (`errObj`), the first `string` (`stack`), and merge any non-null objects into `extraMeta`.

---

### Functions

| Signature | Parameters & Defaults | Returns | Thrown Errors | Description |
| --- | --- | --- | --- | --- |
| `createNestLogger(logger?: Logger)` | `logger = defaultLogger` | `NestLoggerAdapter` | None | Convenience factory returning `new NestLoggerAdapter(logger)`. |
| `createNestLoggerMiddleware(options?: NestMiddlewareOptions)` | `options = {}` | `(req: NestHttpRequestLike, res: NestHttpResponseLike, next: () => void) => void` | None | Functional middleware compatible with `MiddlewareConsumer.apply(...)`. Sanitizes correlation header (generating UUID when missing/invalid), sets both `setHeader` and `header`, runs `next()` inside `store.run(context, ...)`, and logs completed/aborted requests using TC39 `Temporal` elapsed time (`error` for `>=500`, `warn` for `>=400`, `info` otherwise) with `{ method, path, statusCode, durationMs }`. URLs are always sanitized. |
| `logNestException(logger: Logger, exception: unknown, host: NestExecutionContextLike)` | All required | `void` | None | Helper for NestJS `ExceptionFilter`. Reads `method` (default `'UNKNOWN'`), sanitized `path` (`originalUrl ?? url ?? '/'`), `statusCode` (from `exception.getStatus()` if callable, else `500`), `module` (`host.getClass?.()?.name`), and `handler` (`host.getHandler?.()?.name`). Logs at `'error'` when `statusCode >= 500` else `'warn'` with message `` `Exception in ${method} ${path}` `` and `{ method, path, statusCode, handler, err: exception }`. |

---

## Usage Examples

### 1. Quick Start — NestJS Bootstrap & DI Provider

```ts
// main.ts
import { NestFactory } from '@nestjs/core';
import { configureLogger } from '@co-company/logger';
import { createNestLogger } from '@co-company/logger/nestjs';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  configureLogger({
    project: 'commerce-suite',
    service: 'catalog-api',
    environment: 'production',
    level: 'info',
    format: 'json',
  });

  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });

  app.useLogger(createNestLogger());
  await app.listen(3000);
}

void bootstrap();
```

```ts
// logger.module.ts
import { Global, Module } from '@nestjs/common';
import { logger } from '@co-company/logger';
import { CO_LOGGER_TOKEN } from '@co-company/logger/nestjs';

@Global()
@Module({
  providers: [
    {
      provide: CO_LOGGER_TOKEN,
      useValue: logger,
    },
  ],
  exports: [CO_LOGGER_TOKEN],
})
export class LoggerModule {}
```

### 2. Correlation Context & HTTP Access Middleware in `AppModule`

```ts
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { createNestLoggerMiddleware } from '@co-company/logger/nestjs';

@Module({})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(
        createNestLoggerMiddleware({
          correlationHeader: 'x-correlation-id',
          validateUuid: true,
          extractContext: (req) => {
            const tenant = req.headers?.['x-tenant-id'];
            return typeof tenant === 'string' ? { tenantId: tenant } : {};
          },
        }),
      )
      .forRoutes('*');
  }
}
```

### 3. Global Exception Filter Using `logNestException`

```ts
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
} from '@nestjs/common';
import type { Logger } from '@co-company/logger';
import { CO_LOGGER_TOKEN, logNestException } from '@co-company/logger/nestjs';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(@Inject(CO_LOGGER_TOKEN) private readonly logger: Logger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    logNestException(this.logger, exception, host);

    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const response = host.switchToHttp().getResponse<{
      status(code: number): { json(body: unknown): void };
    }>();

    response.status(status).json({
      statusCode: status,
      timestamp: Temporal.Now.instant().toString(),
      message: exception instanceof HttpException ? exception.message : 'Internal server error',
    });
  }
}
```

### 4. Using `NestLoggerAdapter` Directly with Structured Metadata & Dynamic Levels

```ts
import { createLogger } from '@co-company/logger';
import { NestLoggerAdapter } from '@co-company/logger/nestjs';

const coreLogger = createLogger({
  service: 'worker-api',
  level: 'debug',
  format: 'json',
});

const nestLogger = new NestLoggerAdapter(coreLogger);

// Trailing string creates child logger with { module: 'InvoiceSyncService' }
nestLogger.log('Sync cycle started', { batchSize: 120 }, 'InvoiceSyncService');

// Error with stack trace string & context name
const err = new Error('Upstream timeout');
nestLogger.error('Sync failed', err, 'InvoiceSyncService');

// Dynamically restrict output to warnings and errors only
nestLogger.setLogLevels(['warn', 'error', 'fatal']);

// Silence completely via empty array
nestLogger.setLogLevels([]);
```

---

## See Also

- [Package README](../../README.md)
- [Architecture Overview](../ARCHITECTURE.md)
- [`@co-company/logger/express`](./express.md)
- [`@co-company/logger/fastify`](./fastify.md)
