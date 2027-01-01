> **Idioma:** [English](./levels-and-time.md) | **Español** · [README del paquete](../../README.es.md)

# Niveles de log, formateo de tiempo con `Temporal` y configuración de entorno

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

## Descripción general

Estos tres módulos controlan cómo `@co-company/logger` ordena y filtra los niveles de log (`src/levels.ts`), formatea marcas de tiempo TC39 `Temporal.Instant` (`src/time.ts`) y deriva valores por defecto según el entorno y las variables de entorno (`src/config/env.ts`).

### Cuándo usar cada API

| Caso de uso | API recomendada |
| --- | --- |
| Validar o convertir flags CLI o variables de entorno a `LogLevelWithSilent` | `parseLogLevel`, `isValidLogLevel` |
| Evitar serializar metadatos costosos si el nivel está deshabilitado | `shouldLog(level, minLevel)` (o `logger.isLevelEnabled(level)`) |
| Mapear niveles internos a severidades de Cloud Logging u OpenTelemetry | `LEVEL_SEVERITY`, `OTEL_SEVERITY_NUMBERS` |
| Formatear `Temporal.Instant` de forma consistente en formateadores propios | `formatIsoTimestamp`, `formatLocalDateTime`, `formatLocalTimeOnly`, `formatTimestamp` |
| Inspeccionar o sobrescribir presets de entorno en Node.js o pruebas | `ENVIRONMENT_PRESETS`, `resolveEnvironment`, `resolveConfigFromEnv` |

---

## Referencia de API

### Niveles de log (`src/levels.ts`)

Los 7 símbolos siguientes se reexportan desde `@co-company/logger`.

#### Constantes

| Constante | Tipo | Valor |
| --- | --- | --- |
| `LOG_LEVELS` | `readonly LogLevel[]` | `["trace", "debug", "info", "warn", "error", "fatal"]` |
| `LEVEL_VALUES` | `Readonly<Record<LogLevelWithSilent, number>>` | `trace: 10`, `debug: 20`, `info: 30`, `warn: 40`, `error: 50`, `fatal: 60`, `silent: Number.POSITIVE_INFINITY` |
| `LEVEL_SEVERITY` | `Readonly<Record<LogLevel, string>>` | `trace: "DEBUG"`, `debug: "DEBUG"`, `info: "INFO"`, `warn: "WARNING"`, `error: "ERROR"`, `fatal: "CRITICAL"` (compatible con Google Cloud Logging / OpenTelemetry) |
| `OTEL_SEVERITY_NUMBERS` | `Readonly<Record<LogLevel, number>>` | `trace: 1`, `debug: 5`, `info: 9`, `warn: 13`, `error: 17`, `fatal: 21` (OTel Logs Data Model) |

#### Tabla comparativa de niveles

| Nivel | `LEVEL_VALUES` | `LEVEL_SEVERITY` | `OTEL_SEVERITY_NUMBERS` | Alias aceptados (tras `trim().toLowerCase()`) |
| --- | --- | --- | --- | --- |
| `"trace"` | `10` | `"DEBUG"` | `1` | `"trace"`, `"verbose"` |
| `"debug"` | `20` | `"DEBUG"` | `5` | `"debug"` |
| `"info"` | `30` | `"INFO"` | `9` | `"info"`, `"log"` |
| `"warn"` | `40` | `"WARNING"` | `13` | `"warn"`, `"warning"` |
| `"error"` | `50` | `"ERROR"` | `17` | `"error"`, `"err"` |
| `"fatal"` | `60` | `"CRITICAL"` | `21` | `"fatal"`, `"critical"` |
| `"silent"` | `Infinity` | — | — | `"silent"`, `"none"`, `"off"` |

#### Funciones

| Función | Firma | Comportamiento |
| --- | --- | --- |
| `parseLogLevel` | `(raw: string \| undefined, fallback: LogLevelWithSilent) => LogLevelWithSilent` | Retorna `fallback` si `raw` es vacío/`undefined` o no coincide con ningún alias. Aplica `trim().toLowerCase()` y comprueba `Object.hasOwn(LEVEL_ALIASES, normalized)`. |
| `isValidLogLevel` | `(raw: string) => raw is LogLevelWithSilent` | Type guard que retorna `true` cuando `raw.trim().toLowerCase()` es una propiedad propia de `LEVEL_ALIASES`. Nota: también acepta alias como `"warning"` y `"off"` además de los nombres canónicos. |
| `shouldLog` | `(messageLevel: LogLevel, minLevel: LogLevelWithSilent) => boolean` | Retorna `false` si `minLevel === "silent"`; en caso contrario retorna `LEVEL_VALUES[messageLevel] >= LEVEL_VALUES[minLevel]`. |

---

### Formateo de tiempo (`src/time.ts`)

Todas las marcas de tiempo en `@co-company/logger` utilizan TC39 `Temporal.Instant` (nunca `Date` heredado).

| Función | Firma | Exportada desde `@co-company/logger` | Comportamiento |
| --- | --- | --- | --- |
| `formatIsoTimestamp` | `(instant: Temporal.Instant) => string` | Sí | Retorna `instant.toString()`. |
| `formatLocalDateTime` | `(instant: Temporal.Instant, timeZone?: string) => string` | Sí | `timeZone = Temporal.Now.timeZoneId()` por defecto. Convierte con `instant.toZonedDateTimeISO(timeZone)` y retorna `YYYY-MM-DD HH:mm:ss.SSS`. |
| `formatLocalTimeOnly` | `(instant: Temporal.Instant, timeZone?: string) => string` | Sí | `timeZone = Temporal.Now.timeZoneId()` por defecto. Convierte con `instant.toZonedDateTimeISO(timeZone)` y retorna `HH:mm:ss.SSS`. |
| `formatTimestamp` | `(instant: Temporal.Instant, format: TimestampFormat) => string \| number \| undefined` | Sí | Si `format` es una función, retorna `format(instant)`. Si no: `"iso"` → `formatIsoTimestamp`, `"local"` → `formatLocalDateTime`, `"time"` → `formatLocalTimeOnly`, `"epoch"` → `instant.epochMilliseconds`, `"none"` → `undefined`. |
| `elapsedMsSince` | `(start: Temporal.Instant) => number` | **No** (solo desde `src/time.ts`) | Calcula `(Temporal.Now.instant().epochNanoseconds - start.epochNanoseconds)` y retorna milisegundos redondeados a 2 decimales (`Math.round(Number(diffNs) / 10_000) / 100`). |

---

### Configuración de entorno (`src/config/env.ts`)

#### `ENVIRONMENT_PRESETS`

`Readonly<Record<LogEnvironment, EnvironmentDefaults>>`, reexportado desde `@co-company/logger`:

| Entorno | `level` | `format` | `colors` | `timestamp` | `includeHostMetadata` | `includeStack` |
| --- | --- | --- | --- | --- | --- | --- |
| `development` | `"debug"` | `"pretty"` | `"auto"` | `"local"` | `false` | `true` |
| `test` | `"silent"` | `"json"` | `false` | `"iso"` | `false` | `true` |
| `staging` | `"info"` | `"json"` | `false` | `"iso"` | `true` | `"errors-only"` |
| `production` | `"info"` | `"json"` | `false` | `"iso"` | `true` | `"errors-only"` |

#### `EnvironmentDefaults` (tipo interno)

Exportado desde `src/config/env.ts` (no se reexporta directamente desde `@co-company/logger`):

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

#### Funciones

| Función | Firma | Comportamiento |
| --- | --- | --- |
| `resolveEnvironment` | `(env?: Record<string, string \| undefined>) => LogEnvironment` | `env = typeof process !== "undefined" ? process.env : {}` por defecto. Retorna `"test"` si `env.VITEST === "true"` o `env.JEST_WORKER_ID !== undefined`. Si no, evalúa `env.NODE_ENV?.trim().toLowerCase()`: `"production"`/`"prod"` → `"production"`, `"staging"`/`"stage"` → `"staging"`, `"test"`/`"testing"` → `"test"`, resto → `"development"`. |
| `resolveConfigFromEnv` | `(overrides?: LoggerConfig, env?: Record<string, string \| undefined>) => LoggerConfig` | `overrides = {}` y `env = typeof process !== "undefined" ? process.env : {}` por defecto. Calcula `environment = overrides.environment ?? resolveEnvironment(env)` y toma `preset = ENVIRONMENT_PRESETS[environment]`. Precedencia: **`overrides` explícitos > variables de entorno > `ENVIRONMENT_PRESETS[environment]`**. Cuando `resolvedFormat === "json"`, el timestamp por defecto pasa a `"iso"` aunque el preset indique `"local"`. |

#### Variables de entorno reconocidas

| Variable | Valores aceptados (tras `trim().toLowerCase()` salvo indicación) | Efecto |
| --- | --- | --- |
| `VITEST` | `"true"` (coincidencia exacta) | Fuerza `resolveEnvironment()` a retornar `"test"`. |
| `JEST_WORKER_ID` | Cualquier valor definido (`!== undefined`) | Fuerza `resolveEnvironment()` a retornar `"test"`. |
| `NODE_ENV` | `"production"`/`"prod"`, `"staging"`/`"stage"`, `"test"`/`"testing"`, resto `"development"` | Selecciona el preset de `LogEnvironment`. |
| `LOG_LEVEL` | Cualquier alias aceptado por `parseLogLevel` | Sobrescribe `level` (valores inválidos usan `preset.level`). |
| `LOG_FORMAT` | `"pretty"`, `"json"` | Sobrescribe `format` (otros valores se ignoran). |
| `LOG_JSON_PRESET` | `"standard"`, `"gcp"`, `"otel"` | Define `jsonPreset` (se omite del resultado si no hay override ni variable válida). |
| `NO_COLOR` | Cualquier cadena no vacía (`!== undefined && !== ""`) | Fuerza `colors: false`, con prioridad sobre `LOG_COLORS`. |
| `LOG_COLORS` | `"true"`/`"1"`/`"yes"` → `true`; `"false"`/`"0"`/`"no"` → `false`; `"auto"` → `"auto"` | Sobrescribe `colors` cuando `NO_COLOR` no está definido o está vacío. |
| `LOG_TIMESTAMP_FORMAT` | `"iso"`, `"local"`, `"time"`, `"epoch"`, `"none"` | Sobrescribe `timestamp` (otros valores se ignoran). |
| `LOG_SERVICE` | Cadena no vacía tras `trim()` | Define `service` (se omite si no hay override ni variable no vacía). |
| `LOG_PROJECT` | Cadena no vacía tras `trim()` | Define `project` (se omite si no hay override ni variable no vacía). |

> **Seguridad en navegador/edge:** Tanto `resolveEnvironment` como `resolveConfigFromEnv` comprueban `typeof process !== "undefined"` antes de leer `process.env`, y aceptan un mapa `env` opcional para probar o inyectar configuración sin mutar globales.

---

## Ejemplos

### 1. Inicio rápido: analizar y validar niveles dinámicos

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

// Valores inválidos usan el fallback de forma segura
const safeLevel = parseLogLevel('loud', 'info'); // 'info'

// Recorrer niveles canónicos y sus mapeos de observabilidad
for (const lvl of LOG_LEVELS) {
    console.log(lvl, LEVEL_SEVERITY[lvl], OTEL_SEVERITY_NUMBERS[lvl]);
}
```

### 2. Formateo de `Temporal.Instant` y formateadores personalizados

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

// Función formateadora con Temporal en LoggerConfig
const bogotaLogger = createLogger({
    service: 'payments-api',
    timestamp: (ts) => `${formatLocalDateTime(ts, 'America/Bogota')} COT`,
});

bogotaLogger.info('Cierre diario del libro contable', {
    businessDate: Temporal.PlainDate.from('2026-12-31').toString(),
});
```

### 3. Previsualizar y sobrescribir presets sin mutar `process.env`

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

// Los overrides explícitos siempre tienen prioridad sobre las variables de entorno
const resolvedConfig = resolveConfigFromEnv(
    {
        level: 'warn', // sobrescribe LOG_LEVEL='verbose'
        timestamp: 'iso',
    },
    simulatedEnv,
);

const log = createLogger(resolvedConfig);
log.warn('Stock bajo en almacén', { sku: 'CO-4821', remaining: 3 });
```

### 4. Comportamiento del timestamp cuando `format` es `'json'`

```ts
import { resolveConfigFromEnv } from '@co-company/logger';

// En desarrollo el preset usa 'local', pero cambiar format a 'json'
// establece 'iso' por defecto salvo que se sobrescriba explícitamente.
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
