# `src/` — Punto de entrada, niveles, tiempo (`Temporal`) y tipos base

Esta carpeta contiene el punto de entrada principal de `@co-company/logger` y las primitivas fundamentales compartidas por toda la librería:

- **`index.ts`**: archivo *barrel* que re-exporta la API pública principal del paquete para Node.js.
- **`levels.ts`**: constantes de niveles, severidades GCP/OpenTelemetry, normalización de alias y lógica de filtrado.
- **`time.ts`**: utilidades de formateo de marcas temporales y medición de latencias construidas 100% sobre la API nativa TC39 `Temporal`.
- **`types.ts`**: definiciones de tipos e interfaces globales del sistema de logging.

---

## 1. `index.ts` — Re-exportaciones principales

`src/index.ts` centraliza todas las exportaciones públicas del entrypoint raíz (`@co-company/logger`):

- **Núcleo (`./core/logger.js`)**: `CoLogger`, `createLogger`, `getDefaultLogger`, `configureDefaultLogger`, `silenceDefaultLogger`.
- **Configuración (`./config/env.js`)**: `ENVIRONMENT_PRESETS`, `resolveConfigFromEnv`, `resolveEnvironment`.
- **Contexto asíncrono (`./context/store.js`)**: `LogContextStore`, `defaultLogContext`, `runWithLogContext`, `getLogContext`, `updateLogContext`.
- **Formateadores (`./formatters/`)**: `createJsonFormatter`, `JsonFormatterOptions`, `createPrettyFormatter`, `resolveColorsEnabled`, `PrettyFormatterOptions`.
- **Niveles (`./levels.js`)**: `LOG_LEVELS`, `LEVEL_VALUES`, `LEVEL_SEVERITY`, `OTEL_SEVERITY_NUMBERS`, `parseLogLevel`, `isValidLogLevel`, `shouldLog`.
- **Seguridad (`./security/redactor.js`)**: `createRedactor`, `DEFAULT_REDACTION_REPLACEMENT`, `DEFAULT_SENSITIVE_KEYS`, `DEFAULT_SENSITIVE_KEY_PATTERNS`, `Redactor`.
- **Serialización (`./serialization/serializer.js`)**: `resolveSerializationOptions`, `safeJsonStringify`, `serializeError`, `serializeValue`, `ResolvedSerializationOptions`.
- **Tiempo (`./time.js`)**: `formatIsoTimestamp`, `formatLocalDateTime`, `formatLocalTimeOnly`, `formatTimestamp`.
- **Transportes (`./transports/index.js`)**: `BrowserConsoleTransport`, `CallbackTransport`, `ConsoleTransport`, `FileTransport`, `MemoryTransport`, `RotatingFileTransport`, `StreamTransport` y todas sus interfaces de opciones.
- **Tipos (`./types.js`)**: todos los tipos e interfaces base.

```ts
import {
    createLogger,
    ConsoleTransport,
    FileTransport,
    runWithLogContext,
    type LoggerConfig,
} from "@co-company/logger";

const config: LoggerConfig = {
    service: "orders-api", // Nombre lógico del servicio
    module: "checkout", // Submódulo dentro del servicio
    environment: "production", // Entorno de ejecución (activa preset de producción)
    level: "info", // Nivel mínimo de emisión
    format: "json", // Formato estructurado JSON
    jsonPreset: "otel", // Esquema compatible con OpenTelemetry Logs
    transports: [
        new ConsoleTransport({ stderrForErrors: true }), // stdout para info/warn y stderr para error/fatal
        new FileTransport({ filePath: "./logs/orders.ndjson", minLevel: "warn" }), // Persiste solo warn+
    ],
};

const logger = createLogger(config);

runWithLogContext({ correlationId: "req-1001", tenantId: "tenant-co" }, () => {
    logger.info("Orden confirmada", { orderId: "ORD-992", total: 149.5 });
});
```

---

## 2. `levels.ts` — Niveles de log y severidades

### Constantes exportadas

#### `LOG_LEVELS`
Lista ordenada de menor a mayor severidad de todos los niveles activos (`readonly LogLevel[]`):
`["trace", "debug", "info", "warn", "error", "fatal"]`.

#### `LEVEL_VALUES`
Mapa numérico (`Readonly<Record<LogLevelWithSilent, number>>`) usado para comparar umbrales de filtrado:

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `trace` | `number` | `10` | Valor numérico para trazas muy detalladas. |
| `debug` | `number` | `20` | Valor numérico para depuración técnica. |
| `info` | `number` | `30` | Valor numérico para eventos operativos normales. |
| `warn` | `number` | `40` | Valor numérico para advertencias recuperables. |
| `error` | `number` | `50` | Valor numérico para errores que impiden una operación. |
| `fatal` | `number` | `60` | Valor numérico para fallos críticos del proceso. |
| `silent` | `number` | `Number.POSITIVE_INFINITY` | Desactiva por completo toda emisión de logs. |

#### `LEVEL_SEVERITY`
Mapa de severidades (`Readonly<Record<LogLevel, string>>`) compatible con Google Cloud Logging y OpenTelemetry:

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `trace` | `string` | `"DEBUG"` | Severidad estándar mapeada para `trace`. |
| `debug` | `string` | `"DEBUG"` | Severidad estándar mapeada para `debug`. |
| `info` | `string` | `"INFO"` | Severidad estándar mapeada para `info`. |
| `warn` | `string` | `"WARNING"` | Severidad estándar mapeada para `warn`. |
| `error` | `string` | `"ERROR"` | Severidad estándar mapeada para `error`. |
| `fatal` | `string` | `"CRITICAL"` | Severidad estándar mapeada para `fatal`. |

#### `OTEL_SEVERITY_NUMBERS`
Números de severidad según el OpenTelemetry Logs Data Model (`Readonly<Record<LogLevel, number>>`):

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `trace` | `number` | `1` | Severidad OTel (`TRACE`). |
| `debug` | `number` | `5` | Severidad OTel (`DEBUG`). |
| `info` | `number` | `9` | Severidad OTel (`INFO`). |
| `warn` | `number` | `13` | Severidad OTel (`WARN`). |
| `error` | `number` | `17` | Severidad OTel (`ERROR`). |
| `fatal` | `number` | `21` | Severidad OTel (`FATAL`). |

---

### `parseLogLevel(raw, fallback)`

Convierte una cadena arbitraria (por ejemplo desde variables de entorno) en un `LogLevelWithSilent` válido, aceptando alias comunes insensibles a mayúsculas y espacios (`verbose` → `trace`, `log` → `info`, `warning` → `warn`, `err` → `error`, `critical` → `fatal`, `none`/`off` → `silent`). Si no reconoce el valor, devuelve `fallback`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string \| undefined` | *(requerido)* | Cadena de entrada a normalizar y resolver. |
| `fallback` | `LogLevelWithSilent` | *(requerido)* | Nivel devuelto si `raw` es `undefined`, vacío o no reconocido. |

**Retorno:** `LogLevelWithSilent`.

### `isValidLogLevel(raw)`

*Type guard* que verifica si una cadena corresponde a un nivel oficial o alias válido (incluyendo `"silent"`, `"none"`, `"off"`, `"warning"`, `"verbose"`, `"err"`, `"critical"`, `"log"`).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `raw` | `string` | *(requerido)* | Cadena a validar tras aplicar `.trim().toLowerCase()`. |

**Retorno:** `raw is LogLevelWithSilent` (`boolean`).

### `shouldLog(messageLevel, minLevel)`

Evalúa si un mensaje con nivel `messageLevel` debe emitirse dado el umbral mínimo `minLevel`. Siempre devuelve `false` si `minLevel === "silent"`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `messageLevel` | `LogLevel` | *(requerido)* | Nivel del registro que se intenta emitir. |
| `minLevel` | `LogLevelWithSilent` | *(requerido)* | Umbral mínimo configurado en el logger o transporte. |

**Retorno:** `boolean`.

```ts
import {
    LOG_LEVELS,
    LEVEL_VALUES,
    LEVEL_SEVERITY,
    OTEL_SEVERITY_NUMBERS,
    parseLogLevel,
    isValidLogLevel,
    shouldLog,
} from "@co-company/logger";

const rawInput = "WARNING";
const valid = isValidLogLevel(rawInput); // true: "WARNING" es alias válido de "warn"
const minLevel = parseLogLevel(rawInput, "info"); // "warn" (usa "info" si falla el parseo)

if (valid && shouldLog("error", minLevel)) {
    console.log({
        levels: LOG_LEVELS, // ["trace", "debug", "info", "warn", "error", "fatal"]
        numericWeight: LEVEL_VALUES.error, // 50
        gcpSeverity: LEVEL_SEVERITY.error, // "ERROR"
        otelSeverity: OTEL_SEVERITY_NUMBERS.error, // 17
    });
}
```

---

## 3. `time.ts` — Formateo de tiempo y latencia con TC39 `Temporal`

Todas las operaciones de fecha, hora y medición de duración usan exclusivamente `Temporal.Instant` y `Temporal.Now`.

### `formatIsoTimestamp(instant)`

Serializa un `Temporal.Instant` en formato ISO 8601 UTC estándar (ej. `"2026-06-15T14:30:05.123Z"`).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `instant` | `Temporal.Instant` | *(requerido)* | Instante UTC a convertir a cadena ISO 8601. |

**Retorno:** `string`.

### `formatLocalDateTime(instant, timeZone?)`

Convierte un `Temporal.Instant` a fecha y hora local con milisegundos (`YYYY-MM-DD HH:mm:ss.SSS`) en la zona horaria indicada.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `instant` | `Temporal.Instant` | *(requerido)* | Instante a formatear en hora local. |
| `timeZone` | `string` | `Temporal.Now.timeZoneId()` | Identificador IANA de zona horaria (ej. `"America/Bogota"`, `"UTC"`). |

**Retorno:** `string`.

### `formatLocalTimeOnly(instant, timeZone?)`

Convierte un `Temporal.Instant` únicamente a hora local con milisegundos (`HH:mm:ss.SSS`).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `instant` | `Temporal.Instant` | *(requerido)* | Instante a formatear. |
| `timeZone` | `string` | `Temporal.Now.timeZoneId()` | Identificador IANA de zona horaria. |

**Retorno:** `string`.

### `formatTimestamp(instant, format)`

Formatea un `Temporal.Instant` según el `TimestampFormat` configurado (`"iso"`, `"local"`, `"time"`, `"epoch"`, `"none"` o una función personalizada).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `instant` | `Temporal.Instant` | *(requerido)* | Instante a formatear. |
| `format` | `TimestampFormat` | *(requerido)* | Modo de formateo o función `(instant: Temporal.Instant) => string`. |

**Retorno:** `string | number | undefined` (`number` para `"epoch"`, `undefined` para `"none"`).

### `elapsedMsSince(start)`

Calcula el tiempo transcurrido en milisegundos desde `start` hasta `Temporal.Now.instant()`, con precisión redondeada a 2 decimales usando `epochNanoseconds`. *(Exportada internamente desde `src/time.ts` para adaptadores HTTP).*

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `start` | `Temporal.Instant` | *(requerido)* | Instante inicial de referencia capturado al comenzar la operación. |

**Retorno:** `number`.

```ts
import {
    formatIsoTimestamp,
    formatLocalDateTime,
    formatLocalTimeOnly,
    formatTimestamp,
} from "@co-company/logger";
import { elapsedMsSince } from "./time.js";

const startedAt = Temporal.Now.instant(); // Captura instante exacto con Temporal

const iso = formatIsoTimestamp(startedAt); // "2026-06-15T18:45:00.120Z"
const bogotaDateTime = formatLocalDateTime(startedAt, "America/Bogota"); // "2026-06-15 13:45:00.120"
const utcTimeOnly = formatLocalTimeOnly(startedAt, "UTC"); // "18:45:00.120"
const epochMs = formatTimestamp(startedAt, "epoch"); // Milisegundos epoch como number
const custom = formatTimestamp(startedAt, (inst) => `ts:${inst.epochSeconds}`); // Formateador custom

const durationMs = elapsedMsSince(startedAt); // Latencia en ms con 2 decimales
console.log({ iso, bogotaDateTime, utcTimeOnly, epochMs, custom, durationMs });
```

---

## 4. `types.ts` — Tipos e interfaces globales

### Alias de tipos exportados

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `LogLevel` | `"trace" \| "debug" \| "info" \| "warn" \| "error" \| "fatal"` | — | Niveles activos de severidad. |
| `LogLevelWithSilent` | `LogLevel \| "silent"` | — | Niveles de configuración incluyendo modo silencioso. |
| `LogEnvironment` | `"development" \| "test" \| "staging" \| "production"` | — | Entornos reconocidos para presets automáticos. |
| `LogOutputFormat` | `"pretty" \| "json"` | — | Formatos integrados de salida. |
| `JsonSchemaPreset` | `"standard" \| "gcp" \| "otel"` | — | Esquema JSON emitido por `createJsonFormatter`. |
| `TimestampFormat` | `"iso" \| "local" \| "time" \| "epoch" \| "none" \| ((instant: Temporal.Instant) => string)` | — | Estrategia de formateo para la marca temporal. |
| `ColorMode` | `boolean \| "auto"` | — | Control de colores ANSI (`"auto"` respeta TTY, `NO_COLOR`, `FORCE_COLOR`, `CI`). |
| `LogMeta` | `Record<string, unknown>` | — | Objeto libre de metadatos estructurados adjuntos a un log. |

---

### `SerializedError`

Representación estructurada, segura y serializable de un error JavaScript/Node.js.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `name` | `string` | *(requerido)* | Nombre de la clase de error (ej. `"TypeError"`). |
| `message` | `string` | *(requerido)* | Mensaje sanitizado y truncado del error. |
| `code` | `string \| number \| undefined` | `undefined` | Código de error opcional (ej. `"ECONNREFUSED"` o código de dominio). |
| `statusCode` | `number \| undefined` | `undefined` | Código HTTP asociado (tomado de `err.statusCode` o `err.status`). |
| `stack` | `string \| undefined` | `undefined` | Traza de pila sanitizada, incluida según política `includeStack`. |
| `cause` | `SerializedError \| unknown` | `undefined` | Error o valor encadenado mediante `error.cause`. |
| `errors` | `readonly unknown[] \| undefined` | `undefined` | Suberrores serializados cuando el error es un `AggregateError`. |
| `details` | `unknown` | `undefined` | Metadatos adicionales tomados de `error.details`. |

---

### `LogContext`

Campos propagados automáticamente a través de `LogContextStore` (`AsyncLocalStorage`) o pasados como contexto de ejecución.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `correlationId` | `string \| undefined` | `undefined` | Identificador de correlación extremo a extremo entre servicios. |
| `requestId` | `string \| undefined` | `undefined` | Identificador único de la petición HTTP o trabajo actual. |
| `traceId` | `string \| undefined` | `undefined` | Identificador de traza distribuida (W3C Trace Context / OTel / GCP). |
| `spanId` | `string \| undefined` | `undefined` | Identificador del *span* activo dentro de una traza. |
| `tenantId` | `string \| undefined` | `undefined` | Identificador del inquilino en arquitecturas multi-tenant. |
| `userId` | `string \| undefined` | `undefined` | Identificador del usuario autenticado. |
| `sessionId` | `string \| undefined` | `undefined` | Identificador de sesión del usuario. |
| `[key: string]` | `unknown` | — | Cualquier metadato contextual personalizado adicional. |

---

### `LogRecord`

Registro inmutable y normalizado que recibe cada formateador y transporte tras sanitizar y serializar los datos.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `timestamp` | `Temporal.Instant` | *(requerido)* | Instante exacto de emisión obtenido del `clock`. |
| `formattedTimestamp` | `string \| number \| undefined` | *(requerido)* | Resultado de aplicar `TimestampFormat` a `timestamp`. |
| `level` | `LogLevel` | *(requerido)* | Nivel del registro. |
| `levelValue` | `number` | *(requerido)* | Peso numérico correspondiente en `LEVEL_VALUES`. |
| `severity` | `string` | *(requerido)* | Severidad compatible con GCP/OTel tomada de `LEVEL_SEVERITY`. |
| `message` | `string` | *(requerido)* | Mensaje principal tras pasar por `redactor.sanitizeString`. |
| `project` | `string \| undefined` | `undefined` | Nombre del proyecto o namespace configurado. |
| `service` | `string \| undefined` | `undefined` | Nombre del servicio emisor. |
| `module` | `string \| undefined` | `undefined` | Submódulo o componente emisor (asignable también vía `child()`). |
| `version` | `string \| undefined` | `undefined` | Versión desplegada del servicio. |
| `environment` | `LogEnvironment` | *(requerido)* | Entorno de ejecución efectivo. |
| `pid` | `number \| undefined` | `undefined` | ID de proceso (solo si `includeHostMetadata` es `true`). |
| `hostname` | `string \| undefined` | `undefined` | Nombre del host (solo si `includeHostMetadata` es `true`). |
| `correlationId` | `string \| undefined` | `undefined` | ID de correlación promovido al nivel superior. |
| `requestId` | `string \| undefined` | `undefined` | ID de petición promovido al nivel superior. |
| `traceId` | `string \| undefined` | `undefined` | ID de traza promovido al nivel superior. |
| `spanId` | `string \| undefined` | `undefined` | ID de span promovido al nivel superior. |
| `tenantId` | `string \| undefined` | `undefined` | ID de tenant promovido al nivel superior. |
| `userId` | `string \| undefined` | `undefined` | ID de usuario promovido al nivel superior. |
| `context` | `LogMeta \| undefined` | `undefined` | Resto de metadatos serializados y redactados. |
| `error` | `SerializedError \| undefined` | `undefined` | Error principal serializado (pasado como primer argumento, `err` o `error`). |

---

### `LogFormatter`

Contrato para cualquier formateador que transforma un `LogRecord` en texto final.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `format` | `(record: LogRecord) => string` | *(requerido)* | Convierte un `LogRecord` estructurado en su representación en cadena. |

---

### `LogTransport`

Contrato para cualquier destino de escritura (consola, archivo, stream, memoria, callback, navegador).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `name` | `string \| undefined` | `"unnamed-transport"` (en reportes de error) | Nombre identificador del transporte. |
| `minLevel` | `LogLevelWithSilent \| undefined` | `undefined` (hereda nivel del logger) | Nivel mínimo propio del transporte para filtrar registros. |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | `undefined` (hereda formato del logger) | Formato específico para este transporte. |
| `write` | `(record: LogRecord, formatted: string) => void` | *(requerido)* | Recibe el registro estructurado y su texto formateado para escribirlo. |
| `flush` | `(() => Promise<void> \| void) \| undefined` | `undefined` | Vacía buffers pendientes antes de cerrar o finalizar tareas. |
| `close` | `(() => Promise<void> \| void) \| undefined` | `undefined` | Libera recursos abiertos (streams, descriptores, conexiones). |

---

### `RedactionOptions`

Configuración del motor de seguridad y enmascaramiento de secretos.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `enabled` | `boolean \| undefined` | `true` | Activa o desactiva toda la redacción y sanitización. |
| `replacement` | `string \| undefined` | `"[REDACTED]"` | Texto que sustituye valores o secretos redactados. |
| `keys` | `readonly string[] \| undefined` | `[]` (se suma a `DEFAULT_SENSITIVE_KEYS`) | Nombres exactos de claves sensibles adicionales (insensibles a mayúsculas). |
| `keyPatterns` | `readonly RegExp[] \| undefined` | `[]` (se suma a `DEFAULT_SENSITIVE_KEY_PATTERNS`) | Expresiones regulares adicionales para detectar claves sensibles. |
| `allowKeys` | `readonly string[] \| undefined` | `[]` | Lista blanca de claves que nunca se redactan por nombre. |
| `sanitizeStrings` | `boolean \| undefined` | `true` | Redacta secretos embebidos en textos (Bearer/Basic, JWT, claves privadas PEM). |
| `redactUrls` | `boolean \| undefined` | `true` | Redacta contraseñas en URLs (`proto://user:pass@host`) y query params sensibles. |
| `redactPiiEmails` | `boolean \| undefined` | `false` | Enmascara correos electrónicos en textos (ej. `an***@dominio.com`). |
| `sanitizeControlChars` | `boolean \| undefined` | `true` | Elimina secuencias ANSI, caracteres de control y escapa saltos de línea contra *log forging*. |
| `customRedactor` | `((key: string, value: unknown) => unknown) \| undefined` | `undefined` | Hook personalizado; si devuelve un valor distinto de `undefined`, reemplaza al original. |

---

### `SerializationOptions`

Configuración de límites y serialización profunda de valores y errores.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `maxDepth` | `number \| undefined` | `6` | Profundidad máxima de anidamiento de objetos/arreglos antes de truncar con `"[MaxDepth]"`. |
| `maxArrayLength` | `number \| undefined` | `50` | Cantidad máxima de elementos serializados en arreglos, `Map`, `Set` y `AggregateError.errors`. |
| `maxStringLength` | `number \| undefined` | `4096` | Longitud máxima de cadenas antes de truncar (los stacks usan el doble). |
| `includeStack` | `boolean \| "errors-only" \| undefined` | Según entorno (`true` en dev/test, `"errors-only"` en staging/prod) | Controla cuándo incluir `error.stack` (`"errors-only"` solo en `error` y `fatal`). |
| `maxErrorCauseDepth` | `number \| undefined` | `4` | Profundidad máxima al recorrer cadenas `error.cause`. |
| `errorSerializer` | `((error: Error) => SerializedError) \| undefined` | `undefined` | Serializador personalizado que reemplaza la serialización por defecto de `Error`. |

---

### `ContextStoreReader`

Interfaz mínima de solo lectura para integrar un almacén de contexto ambiental en un logger.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `get` | `() => LogContext \| undefined` | *(requerido)* | Devuelve el contexto activo en el flujo de ejecución actual o `undefined`. |

---

### `LoggerConfig`

Objeto de configuración principal aceptado por `createLogger` y `resolveConfigFromEnv`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `level` | `LogLevelWithSilent \| undefined` | Según `LOG_LEVEL` o preset del entorno | Nivel mínimo de emisión del logger. |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | Según `LOG_FORMAT` o preset del entorno | Formato por defecto (`"pretty"`, `"json"` o instancia `LogFormatter`). |
| `jsonPreset` | `JsonSchemaPreset \| undefined` | `"standard"` (o `LOG_JSON_PRESET`) | Esquema usado cuando se formatea en JSON (`"standard"`, `"gcp"`, `"otel"`). |
| `project` | `string \| undefined` | `LOG_PROJECT` o `undefined` | Nombre del proyecto o namespace del servicio. |
| `service` | `string \| undefined` | `LOG_SERVICE` o `undefined` | Nombre del servicio. |
| `module` | `string \| undefined` | `undefined` | Nombre del módulo inicial del logger. |
| `version` | `string \| undefined` | `undefined` | Versión de la aplicación. |
| `environment` | `LogEnvironment \| undefined` | Detectado vía `resolveEnvironment()` | Entorno lógico de ejecución. |
| `defaultContext` | `LogMeta \| undefined` | `{}` | Metadatos estáticos incluidos en cada log emitido por esta instancia. |
| `colors` | `ColorMode \| undefined` | Según `NO_COLOR`/`LOG_COLORS` o preset | Activa, desactiva o autodetecta colores ANSI en formato `pretty`. |
| `timestamp` | `TimestampFormat \| undefined` | `"iso"` en JSON o según preset | Formato de la marca temporal `Temporal`. |
| `includeHostMetadata` | `boolean \| undefined` | `false` en dev/test, `true` en staging/prod | Incluye `pid` y `hostname` en cada `LogRecord`. |
| `transports` | `readonly LogTransport[] \| undefined` | `[new ConsoleTransport()]` | Lista de transportes destino. |
| `redaction` | `RedactionOptions \| undefined` | `{}` (redacción activa por defecto) | Opciones del motor de redacción de secretos. |
| `serialization` | `SerializationOptions \| undefined` | `{}` (límites seguros por defecto) | Opciones de serialización profunda y errores. |
| `contextStore` | `ContextStoreReader \| false \| undefined` | `defaultLogContext` (en Node) / `undefined` (en browser) | Almacén de contexto asíncrono; `false` desactiva la lectura ambiental. |
| `clock` | `(() => Temporal.Instant) \| undefined` | `() => Temporal.Now.instant()` | Reloj inyectable (útil en pruebas deterministas). |
| `onTransportError` | `((error: unknown, transportName: string) => void) \| undefined` | Escribe a `stderr` en Node / no-op en browser | Manejador invocado si `transport.write` lanza una excepción. |

---

### `Logger`

Interfaz pública que implementan tanto los loggers raíz como los loggers hijos creados con `.child()`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `level` | `LogLevelWithSilent` (solo lectura) | Nivel actual del runtime | Devuelve el nivel mínimo activo compartido. |
| `service` | `string \| undefined` (solo lectura) | `undefined` | Servicio asociado a esta instancia. |
| `module` | `string \| undefined` (solo lectura) | `undefined` | Módulo asociado a esta instancia. |
| `environment` | `LogEnvironment` (solo lectura) | Entorno resuelto | Entorno configurado en el runtime. |
| `isLevelEnabled` | `(level: LogLevel) => boolean` | — | Indica si el nivel dado se emitiría con la configuración actual. |
| `setLevel` | `(level: LogLevelWithSilent) => void` | — | Cambia dinámicamente el nivel del logger (y de sus hijos). |
| `setTransports` | `(transports: readonly LogTransport[]) => void` | — | Reemplaza dinámicamente la lista de transportes en tiempo de ejecución. |
| `silence` | `() => void` | — | Establece el nivel en `"silent"` inmediatamente. |
| `trace` / `debug` / `info` / `warn` / `error` / `fatal` | `(msg, ctx?) \| (ctx, msg) \| (err, msg?)` | — | Emite un registro en el nivel indicado aceptando las 3 sobrecargas ergonómicas. |
| `child` | `(bindings: LogMeta & { module?: string; service?: string }) => Logger` | — | Crea un logger derivado con metadatos heredados y runtime compartido. |
| `flush` | `() => Promise<void>` | — | Ejecuta `flush()` en todos los transportes que lo implementen. |
| `close` | `() => Promise<void>` | — | Ejecuta `flush()` y luego `close()` en todos los transportes. |

```ts
import {
    createLogger,
    MemoryTransport,
    type LoggerConfig,
    type LogFormatter,
    type LogRecord,
} from "@co-company/logger";

// Formateador personalizado cumpliendo la interfaz LogFormatter
const compactFormatter: LogFormatter = {
    format(record: LogRecord): string {
        return `[${String(record.formattedTimestamp)}] ${record.severity} ${record.message}`;
    },
};

const memory = new MemoryTransport({
    name: "test-buffer", // Nombre del transporte
    minLevel: "info", // Ignora trace y debug
    maxEntries: 50, // Capacidad del ring-buffer
});

const config: LoggerConfig = {
    project: "co-platform", // Proyecto/namespace global
    service: "billing", // Servicio emisor
    module: "invoices", // Módulo inicial
    version: "1.4.0", // Versión del despliegue
    environment: "production", // Activa includeHostMetadata y stack errors-only
    level: "debug", // Nivel mínimo del logger
    format: compactFormatter, // Formateador custom
    timestamp: "iso", // Marca temporal ISO con Temporal
    defaultContext: { region: "us-east-1" }, // Metadato fijo en todos los logs
    includeHostMetadata: true, // Adjunta pid y hostname
    transports: [memory], // Destino en memoria
    redaction: {
        enabled: true, // Redacción habilitada
        redactPiiEmails: true, // Enmascara emails en mensajes y contexto
        keys: ["taxId"], // Clave sensible adicional
    },
    serialization: {
        maxDepth: 5, // Máxima profundidad de objetos
        maxArrayLength: 20, // Máximo de elementos por arreglo
        maxStringLength: 1024, // Máximo de caracteres por string
        includeStack: "errors-only", // Stack solo en error/fatal
    },
    clock: () => Temporal.Instant.from("2026-06-15T12:00:00Z"), // Reloj determinista
    onTransportError: (err, name) => console.error(`Fallo en ${name}:`, err), // Callback de error
};

const logger = createLogger(config);
logger.info("Factura enviada a cliente@ejemplo.com", { taxId: "900123456", amount: 500 });
await logger.close();
```
