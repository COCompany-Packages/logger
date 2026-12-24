# `src/config/` — Presets por entorno y resolución desde variables de entorno

Esta carpeta (`env.ts`) determina el entorno de ejecución (`development`, `test`, `staging`, `production`), define los valores por defecto recomendados para cada entorno y combina variables de entorno del sistema con sobrescrituras explícitas hechas desde código.

---

## 1. `EnvironmentDefaults`

Interfaz que describe el conjunto de valores predeterminados asociados a cada `LogEnvironment`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `level` | `LogLevelWithSilent` | *(según entorno)* | Nivel mínimo de emisión por defecto. |
| `format` | `LogOutputFormat` | *(según entorno)* | Formato de salida (`"pretty"` o `"json"`). |
| `colors` | `ColorMode` | *(según entorno)* | Política de colores ANSI (`"auto"` o `false`). |
| `timestamp` | `TimestampFormat` | *(según entorno)* | Formato de marca temporal `Temporal`. |
| `includeHostMetadata` | `boolean` | *(según entorno)* | Si se incluyen `pid` y `hostname` en cada registro. |
| `includeStack` | `boolean \| "errors-only"` | *(según entorno)* | Cuándo adjuntar `error.stack` en errores serializados. |

---

## 2. `ENVIRONMENT_PRESETS`

Tabla inmutable (`Readonly<Record<LogEnvironment, EnvironmentDefaults>>`) con la configuración base por entorno:

| Propiedad | `development` | `test` | `staging` | `production` |
| :--- | :--- | :--- | :--- | :--- |
| `level` | `"debug"` | `"silent"` | `"info"` | `"info"` |
| `format` | `"pretty"` | `"json"` | `"json"` | `"json"` |
| `colors` | `"auto"` | `false` | `false` | `false` |
| `timestamp` | `"local"` | `"iso"` | `"iso"` | `"iso"` |
| `includeHostMetadata` | `false` | `false` | `true` | `true` |
| `includeStack` | `true` | `true` | `"errors-only"` | `"errors-only"` |

```ts
import { ENVIRONMENT_PRESETS, type EnvironmentDefaults } from "@co-company/logger";

const prodPreset: EnvironmentDefaults = ENVIRONMENT_PRESETS.production;
console.log({
    level: prodPreset.level, // "info"
    format: prodPreset.format, // "json"
    timestamp: prodPreset.timestamp, // "iso"
    includeHostMetadata: prodPreset.includeHostMetadata, // true
    includeStack: prodPreset.includeStack, // "errors-only"
});
```

---

## 3. `resolveEnvironment(env?)`

Detecta el `LogEnvironment` a partir de un mapa de variables de entorno.

**Reglas de detección (por orden de prioridad):**
1. Si `env.VITEST === "true"` o `env.JEST_WORKER_ID !== undefined` → devuelve `"test"`.
2. Evalúa `env.NODE_ENV` (sin espacios y en minúsculas):
   - `"production"` o `"prod"` → `"production"`.
   - `"staging"` o `"stage"` → `"staging"`.
   - `"test"` o `"testing"` → `"test"`.
   - Cualquier otro valor o ausencia → `"development"`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `env` | `Record<string, string \| undefined>` | `process.env` (o `{}` si `process` no existe) | Diccionario de variables de entorno a inspeccionar. |

**Retorno:** `LogEnvironment`.

```ts
import { resolveEnvironment } from "@co-company/logger";

const env1 = resolveEnvironment({ NODE_ENV: "prod" }); // "production"
const env2 = resolveEnvironment({ NODE_ENV: "stage" }); // "staging"
const env3 = resolveEnvironment({ VITEST: "true", NODE_ENV: "production" }); // "test" (prioridad a runner de tests)
const env4 = resolveEnvironment({}); // "development"

console.log({ env1, env2, env3, env4 });
```

---

## 4. `resolveConfigFromEnv(overrides?, env?)`

Construye un `LoggerConfig` resuelto aplicando la precedencia:
**`overrides` (código) > variables de entorno (`env`) > `ENVIRONMENT_PRESETS[environment]`**.

Además, si el formato final resuelto es `"json"` y no se especificó `timestamp` ni `LOG_TIMESTAMP_FORMAT`, fuerza `"iso"` como timestamp por defecto.

### Parámetros

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `overrides` | `LoggerConfig` | `{}` | Configuración explícita pasada desde código; siempre tiene máxima prioridad. |
| `env` | `Record<string, string \| undefined>` | `process.env` (o `{}` si `process` no existe) | Variables de entorno usadas como fuente intermedia. |

**Retorno:** `LoggerConfig`.

### Variables de entorno soportadas

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | `string` | `"development"` | Determina el entorno (`production`/`prod`, `staging`/`stage`, `test`/`testing`, otro → `development`). |
| `VITEST` | `"true"` | `undefined` | Fuerza el entorno `"test"` cuando es `"true"`. |
| `JEST_WORKER_ID` | `string` | `undefined` | Fuerza el entorno `"test"` si está definida. |
| `LOG_LEVEL` | `string` | Preset del entorno | Nivel mínimo parseado con `parseLogLevel` (acepta alias como `warning`, `off`, `verbose`). |
| `LOG_FORMAT` | `"pretty" \| "json"` | Preset del entorno | Formato de salida; valores distintos se ignoran. |
| `LOG_JSON_PRESET` | `"standard" \| "gcp" \| "otel"` | `undefined` (`"standard"` en `createLogger`) | Esquema JSON cuando se usa salida estructurada. |
| `NO_COLOR` | `string` (cualquier valor definido) | `undefined` | Si está definida (incluso vacía), fuerza `colors: false` por encima de `LOG_COLORS`. |
| `LOG_COLORS` | `"true"\|"1"\|"yes"\|"false"\|"0"\|"no"\|"auto"` | Preset del entorno | Controla `colors` siempre que `NO_COLOR` no esté definida. |
| `LOG_TIMESTAMP_FORMAT` | `"iso"\|"local"\|"time"\|"epoch"\|"none"` | `"iso"` en JSON o preset del entorno | Formato de marca temporal `Temporal`. |
| `LOG_SERVICE` | `string` | `undefined` | Nombre del servicio (se recorta con `.trim()`). |
| `LOG_PROJECT` | `string` | `undefined` | Nombre del proyecto/namespace (se recorta con `.trim()`). |

```ts
import { resolveConfigFromEnv, createLogger } from "@co-company/logger";

// Ejemplo con mapa de variables simulado (en producción basta omitir el segundo argumento)
const resolved = resolveConfigFromEnv(
    {
        module: "payments-worker", // Sobrescritura explícita de módulo
        version: "3.1.0", // Metadato de versión no proveniente de env
        level: "debug", // Tiene prioridad sobre LOG_LEVEL="warn"
    },
    {
        NODE_ENV: "production", // Selecciona preset de producción
        LOG_LEVEL: "warn", // Ignorado porque overrides.level="debug" prevalece
        LOG_FORMAT: "json", // Formato JSON
        LOG_JSON_PRESET: "gcp", // Esquema Google Cloud Logging
        LOG_TIMESTAMP_FORMAT: "iso", // Timestamp ISO 8601 con Temporal
        LOG_SERVICE: "payments-api", // Asigna service="payments-api"
        LOG_PROJECT: "co-fintech", // Asigna project="co-fintech"
        NO_COLOR: "1", // Fuerza colors=false
    },
);

const logger = createLogger(resolved);
logger.debug("Configuración resuelta", {
    resolvedAt: Temporal.Now.instant().toString(),
    environment: resolved.environment, // "production"
    jsonPreset: resolved.jsonPreset, // "gcp"
});
```
