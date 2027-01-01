> **Language:** **English** | [Español](./levels-and-time.es.md) · [Package README](../../README.md)

# Log Levels, Temporal Time Formatting & Environment Config

```ts
import {
    ENVIRONMENT_PRESETS,
    formatIsoTimestamp,
    formatLocalDateTime,
    formatLocalTimeOnly,
    formatTimestamp,
    isValidLogLevel,
    LEVEL_SEVERITY,
    LEVEL_VALUES,
    LOG_LEVELS,
    OTEL_SEVERITY_NUMBERS,
    parseLogLevel,
    resolveConfigFromEnv,
    resolveEnvironment,
    shouldLog,
} from '@co-company/logger';
```

## Overview

These three modules govern how `@co-company/logger` ranks and filters log levels (`src/levels.ts`), formats TC39 `Temporal.Instant` timestamps (`src/time.ts`), and derives environment-aware defaults from environment variables (`src/config/env.ts`).

### When to use each API

| Use case | Recommended API |
| --- | --- |
| Validate or parse CLI flags / env vars into a `LogLevelWithSilent` | `parseLogLevel`, `isValidLogLevel` |
| Gate expensive metadata serialization before logging | `shouldLog(level, minLevel)` (or `logger.isLevelEnabled(level)`) |
| Map internal levels to Cloud Logging or OpenTelemetry severity | `LEVEL_SEVERITY`, `OTEL_SEVERITY_NUMBERS` |
| Format `Temporal.Instant` timestamps consistently in custom formatters | `formatIsoTimestamp`, `formatLocalDateTime`, `formatLocalTimeOnly`, `formatTimestamp` |
| Preview or override environment defaults in Node.js or custom runtimes | `ENVIRONMENT_PRESETS`, `resolveEnvironment`, `resolveConfigFromEnv` |

---

## API Reference

### Log Levels (`src/levels.ts`)

All 7 symbols below are re-exported from `@co-company/logger`.

#### Constants

| Constant | Type | Value |
| --- | --- | --- |
| `LOG_LEVELS` | `readonly LogLevel[]` | `["trace", "debug", "info", "warn", "error", "fatal"]` |
| `LEVEL_VALUES` | `Readonly<Record<LogLevelWithSilent, number>>` | `trace: 10`, `debug: 20`, `info: 30`, `warn: 40`, `error: 50`, `fatal: 60`, `silent: Number.POSITIVE_INFINITY` |
| `LEVEL_SEVERITY` | `Readonly<Record<LogLevel, string>>` | `trace: "DEBUG"`, `debug: "DEBUG"`, `info: "INFO"`, `warn: "WARNING"`, `error: "ERROR"`, `fatal: "CRITICAL"` (Google Cloud Logging / OpenTelemetry compatible) |
| `OTEL_SEVERITY_NUMBERS` | `Readonly<Record<LogLevel, number>>` | `trace: 1`, `debug: 5`, `info: 9`, `warn: 13`, `error: 17`, `fatal: 21` (OTel Logs Data Model) |

#### Level comparison table

| Level | `LEVEL_VALUES` | `LEVEL_SEVERITY` | `OTEL_SEVERITY_NUMBERS` | Accepted string aliases (case-insensitive, trimmed) |
| --- | --- | --- | --- | --- |
| `"trace"` | `10` | `"DEBUG"` | `1` | `"trace"`, `"verbose"` |
| `"debug"` | `20` | `"DEBUG"` | `5` | `"debug"` |
| `"info"` | `30` | `"INFO"` | `9` | `"info"`, `"log"` |
| `"warn"` | `40` | `"WARNING"` | `13` | `"warn"`, `"warning"` |
| `"error"` | `50` | `"ERROR"` | `17` | `"error"`, `"err"` |
| `"fatal"` | `60` | `"CRITICAL"` | `21` | `"fatal"`, `"critical"` |
| `"silent"` | `Infinity` | — | — | `"silent"`, `"none"`, `"off"` |

#### Functions

| Function | Signature | Behavior |
| --- | --- | --- |
| `parseLogLevel` | `(raw: string \| undefined, fallback: LogLevelWithSilent) => LogLevelWithSilent` | Returns `fallback` when `raw` is falsy/undefined or does not match an alias. Trims and lowercases `raw` and checks `Object.hasOwn(LEVEL_ALIASES, normalized)`. |
| `isValidLogLevel` | `(raw: string) => raw is LogLevelWithSilent` | Type guard returning `true` when `raw.trim().toLowerCase()` is an own property of `LEVEL_ALIASES`. Note: returns `true` for aliases such as `"warning"` and `"off"` in addition to canonical levels. |
| `shouldLog` | `(messageLevel: LogLevel, minLevel: LogLevelWithSilent) => boolean` | Returns `false` if `minLevel === "silent"`; otherwise returns `LEVEL_VALUES[messageLevel] >= LEVEL_VALUES[minLevel]`. |

---

### Time Formatting (`src/time.ts`)

All timestamps in `@co-company/logger` use TC39 `Temporal.Instant` (never legacy `Date`).

| Function | Signature | Exported from `@co-company/logger` | Behavior |
| --- | --- | --- | --- |
| `formatIsoTimestamp` | `(instant: Temporal.Instant) => string` | Yes | Returns `instant.toString()`. |
| `formatLocalDateTime` | `(instant: Temporal.Instant, timeZone?: string) => string` | Yes | Default `timeZone = Temporal.Now.timeZoneId()`. Converts via `instant.toZonedDateTimeISO(timeZone)` and returns `YYYY-MM-DD HH:mm:ss.SSS` (2-digit padded month/day/hour/min/sec, 3-digit padded millisecond). |
| `formatLocalTimeOnly` | `(instant: Temporal.Instant, timeZone?: string) => string` | Yes | Default `timeZone = Temporal.Now.timeZoneId()`. Converts via `instant.toZonedDateTimeISO(timeZone)` and returns `HH:mm:ss.SSS`. |
| `formatTimestamp` | `(instant: Temporal.Instant, format: TimestampFormat) => string \| number \| undefined` | Yes | If `format` is a function, returns `format(instant)`. Otherwise dispatches: `"iso"` → `formatIsoTimestamp`, `"local"` → `formatLocalDateTime`, `"time"` → `formatLocalTimeOnly`, `"epoch"` → `instant.epochMilliseconds`, `"none"` → `undefined`. |
| `elapsedMsSince` | `(start: Temporal.Instant) => number` | **No** (exported from `src/time.ts` only) | Computes `(Temporal.Now.instant().epochNanoseconds - start.epochNanoseconds)` and returns milliseconds rounded to 2 decimal places (`Math.round(Number(diffNs) / 10_000) / 100`). |

---

### Environment Configuration (`src/config/env.ts`)

#### `ENVIRONMENT_PRESETS`

`Readonly<Record<LogEnvironment, EnvironmentDefaults>>`, re-exported from `@co-company/logger`:

| Environment | `level` | `format` | `colors` | `timestamp` | `includeHostMetadata` | `includeStack` |
| --- | --- | --- | --- | --- | --- | --- |
| `development` | `"debug"` | `"pretty"` | `"auto"` | `"local"` | `false` | `true` |
| `test` | `"silent"` | `"json"` | `false` | `"iso"` | `false` | `true` |
| `staging` | `"info"` | `"json"` | `false` | `"iso"` | `true` | `"errors-only"` |
| `production` | `"info"` | `"json"` | `false` | `"iso"` | `true` | `"errors-only"` |

#### `EnvironmentDefaults` (internal type export)

Exported from `src/config/env.ts` (not directly re-exported from `@co-company/logger`):

```ts
export interface EnvironmentDefaults {
    readonly level: LogLevelWithSilent;
    readonly format: LogOutputFormat;
    readonly colors: ColorMode;
    readonly timestamp: TimestampFormat;
    readonly includeHostMetadata: boolean;
    readonly includeStack: boolean | "errors-only";
}
```

#### Functions

| Function | Signature | Behavior |
| --- | --- | --- |
| `resolveEnvironment` | `(env?: Record<string, string \| undefined>) => LogEnvironment` | Default `env = typeof process !== "undefined" ? process.env : {}`. Returns `"test"` if `env.VITEST === "true"` or `env.JEST_WORKER_ID !== undefined`. Otherwise inspects `env.NODE_ENV?.trim().toLowerCase()`: `"production"`/`"prod"` → `"production"`, `"staging"`/`"stage"` → `"staging"`, `"test"`/`"testing"` → `"test"`, anything else → `"development"`. |
| `resolveConfigFromEnv` | `(overrides?: LoggerConfig, env?: Record<string, string \| undefined>) => LoggerConfig` | Default `overrides = {}`, `env = typeof process !== "undefined" ? process.env : {}`. Computes `environment = overrides.environment ?? resolveEnvironment(env)` and looks up `preset = ENVIRONMENT_PRESETS[environment]`. Applies precedence: **explicit `overrides` > environment variables > `ENVIRONMENT_PRESETS[environment]`**. When `resolvedFormat === "json"`, default timestamp falls back to `"iso"` even if the environment preset specifies `"local"`. |

#### Recognized Environment Variables

| Variable | Accepted values (trimmed, case-insensitive unless noted) | Effect |
| --- | --- | --- |
| `VITEST` | `"true"` (exact match) | Forces `resolveEnvironment()` to return `"test"`. |
| `JEST_WORKER_ID` | Any defined value (`!== undefined`) | Forces `resolveEnvironment()` to return `"test"`. |
| `NODE_ENV` | `"production"`/`"prod"`, `"staging"`/`"stage"`, `"test"`/`"testing"`, else `"development"` | Selects the `LogEnvironment` preset. |
| `LOG_LEVEL` | Any alias supported by `parseLogLevel` | Overrides `level` (invalid values fall back to `preset.level`). |
| `LOG_FORMAT` | `"pretty"`, `"json"` | Overrides `format` (other values ignored). |
| `LOG_JSON_PRESET` | `"standard"`, `"gcp"`, `"otel"` | Sets `jsonPreset` (omitted from result when neither override nor valid env var is set). |
| `NO_COLOR` | Any non-empty string (`!== undefined && !== ""`) | Forces `colors: false`, taking precedence over `LOG_COLORS`. |
| `LOG_COLORS` | `"true"`/`"1"`/`"yes"` → `true`; `"false"`/`"0"`/`"no"` → `false`; `"auto"` → `"auto"` | Overrides `colors` when `NO_COLOR` is unset/empty. |
| `LOG_TIMESTAMP_FORMAT` | `"iso"`, `"local"`, `"time"`, `"epoch"`, `"none"` | Overrides `timestamp` (other values ignored). |
| `LOG_SERVICE` | Non-empty trimmed string | Sets `service` (omitted when neither override nor non-empty env var is set). |
| `LOG_PROJECT` | Non-empty trimmed string | Sets `project` (omitted when neither override nor non-empty env var is set). |

> **Browser/edge safety:** Both `resolveEnvironment` and `resolveConfigFromEnv` check `typeof process !== "undefined"` before reading `process.env`, and accept an optional `env` record so callers can test or supply configuration without mutating globals.

---

## Examples

### 1. Quick start: parse & validate dynamic log levels

```ts
import {
    isValidLogLevel,
    LEVEL_SEVERITY,
    LOG_LEVELS,
    OTEL_SEVERITY_NUMBERS,
    parseLogLevel,
    shouldLog,
} from '@co-company/logger';

const cliFlag = 'warning';

if (isValidLogLevel(cliFlag)) {
    const resolved = parseLogLevel(cliFlag, 'info'); // 'warn'
    console.log(resolved, shouldLog('info', resolved)); // 'warn' false
    console.log(shouldLog('error', resolved)); // true
}

// Invalid strings safely fall back
const safeLevel = parseLogLevel('loud', 'info'); // 'info'

// Inspect canonical levels and observability mappings
for (const lvl of LOG_LEVELS) {
    console.log(lvl, LEVEL_SEVERITY[lvl], OTEL_SEVERITY_NUMBERS[lvl]);
}
```

### 2. Formatting `Temporal.Instant` timestamps & custom formatters

```ts
import {
    createLogger,
    formatIsoTimestamp,
    formatLocalDateTime,
    formatLocalTimeOnly,
    formatTimestamp,
} from '@co-company/logger';

const instant = Temporal.Instant.from('2026-12-31T18:14:07.250Z');

console.log(formatIsoTimestamp(instant)); // '2026-12-31T18:14:07.25Z'
console.log(formatLocalDateTime(instant, 'UTC')); // '2026-12-31 18:14:07.250'
console.log(formatLocalDateTime(instant, 'America/Bogota')); // '2026-12-31 13:14:07.250'
console.log(formatLocalTimeOnly(instant, 'UTC')); // '18:14:07.250'
console.log(formatTimestamp(instant, 'epoch')); // 1798740847250
console.log(formatTimestamp(instant, 'none')); // undefined

// Custom Temporal formatter function in LoggerConfig
const bogotaLogger = createLogger({
    service: 'payments-api',
    timestamp: (ts) => `${formatLocalDateTime(ts, 'America/Bogota')} COT`,
});

bogotaLogger.info('Ledger closed for the day', {
    businessDate: Temporal.PlainDate.from('2026-12-31').toString(),
});
```

### 3. Previewing & overriding environment presets without mutating `process.env`

```ts
import {
    createLogger,
    ENVIRONMENT_PRESETS,
    resolveConfigFromEnv,
    resolveEnvironment,
} from '@co-company/logger';

const simulatedEnv = {
    NODE_ENV: 'prod',
    LOG_LEVEL: 'verbose', // alias -> 'trace'
    LOG_FORMAT: 'json',
    LOG_JSON_PRESET: 'gcp',
    LOG_SERVICE: 'inventory-api',
    LOG_PROJECT: 'supply-chain',
    NO_COLOR: '1',
};

const env = resolveEnvironment(simulatedEnv); // 'production'
const preset = ENVIRONMENT_PRESETS[env];
console.log(preset.includeStack); // 'errors-only'

// Explicit code overrides always take precedence over env vars
const resolvedConfig = resolveConfigFromEnv(
    {
        level: 'warn', // overrides LOG_LEVEL='verbose'
        timestamp: 'iso',
    },
    simulatedEnv,
);

const log = createLogger(resolvedConfig);
log.warn('Low warehouse stock detected', { sku: 'CO-4821', remaining: 3 });
```

### 4. Handling `format: 'json'` timestamp behavior

```ts
import { resolveConfigFromEnv } from '@co-company/logger';

// In development, preset.timestamp is 'local', but switching format to 'json'
// automatically defaults timestamp to 'iso' unless explicitly overridden.
const jsonInDev = resolveConfigFromEnv(
    { environment: 'development', format: 'json' },
    {},
);
console.log(jsonInDev.timestamp); // 'iso'

const localJsonInDev = resolveConfigFromEnv(
    { environment: 'development', format: 'json', timestamp: 'local' },
    {},
);
console.log(localJsonInDev.timestamp); // 'local'
```
