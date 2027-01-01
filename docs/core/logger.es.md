> **Idioma:** [English](./logger.md) | **Español** · [README del paquete](../../README.es.md)

# Logger principal, fachada proxy y tipos

```ts
import {
    CoLogger,
    configureDefaultLogger,
    configureLogger,
    createLogger,
    createLogInterceptor,
    getDefaultLogger,
    getLogger,
    isLoggerConfigured,
    logger,
    matchesLogInterceptor,
    resetDefaultLogger,
    resetLogger,
    silenceDefaultLogger,
    silenceLogger,
    type ColorMode,
    type ContextStoreReader,
    type CustomLogInterceptorOptions,
    type JsonSchemaPreset,
    type LogContext,
    type LogEnvironment,
    type LogFormatter,
    type Logger,
    type LoggerConfig,
    type LogInterceptor,
    type LogInterceptorDisposer,
    type LogInterceptorMatcher,
    type LogLevel,
    type LogLevelWithSilent,
    type LogMeta,
    type LogOutputFormat,
    type LogRecord,
    type LogTransport,
    type RedactionOptions,
    type SerializationOptions,
    type SerializedError,
    type TimestampFormat,
} from '@co-company/logger';
```

## Descripción general

El subsistema principal del logger ofrece una implementación estructurada, independiente del entorno de ejecución y nativa de `Temporal` (`CoLogger`), una fábrica para Node.js (`createLogger`), un gestor de singleton a nivel de proceso (`configureLogger` / `getLogger` / `resetLogger` / `silenceLogger`), un proxy global dinámico (`logger`) y utilidades para interceptores de logs (`createLogInterceptor` / `matchesLogInterceptor`).

También define los contratos TypeScript compartidos en `src/types.ts` que utilizan los formateadores, transportes, almacenes de contexto, redactores de seguridad, entrypoints de navegador y adaptadores de frameworks.

> **Reexportaciones del barril (`src/index.ts`):** Además de los símbolos documentados en esta página, el entrypoint raíz `@co-company/logger` reexporta utilidades de módulos hermanos:
> - **Niveles, tiempo y entorno:** [Niveles, tiempo y configuración de entorno](./levels-and-time.es.md) (`LOG_LEVELS`, `LEVEL_VALUES`, `LEVEL_SEVERITY`, `OTEL_SEVERITY_NUMBERS`, `parseLogLevel`, `isValidLogLevel`, `shouldLog`, `formatIsoTimestamp`, `formatLocalDateTime`, `formatLocalTimeOnly`, `formatTimestamp`, `ENVIRONMENT_PRESETS`, `resolveEnvironment`, `resolveConfigFromEnv`)
> - **Formateadores y serialización:** [Formateadores y serialización](./formatters-and-serialization.es.md) (`createJsonFormatter`, `JsonFormatterOptions`, `createPrettyFormatter`, `resolveColorsEnabled`, `PrettyFormatterOptions`, `resolveSerializationOptions`, `safeJsonStringify`, `serializeError`, `serializeValue`, `ResolvedSerializationOptions`)
> - **Seguridad / redacción:** `createRedactor`, `DEFAULT_REDACTION_REPLACEMENT`, `DEFAULT_SENSITIVE_KEY_PATTERNS`, `DEFAULT_SENSITIVE_KEYS`, `Redactor` (`src/security/redactor.ts`)
> - **Almacén de contexto:** `defaultLogContext`, `getLogContext`, `LogContextStore`, `runWithLogContext`, `updateLogContext` (`src/context/store.ts`)
> - **Transportes:** `BrowserConsoleTransport`, `CallbackTransport`, `ConsoleTransport`, `FileTransport`, `MemoryTransport`, `RotatingFileTransport`, `StreamTransport` y sus tipos de opciones/entradas (`src/transports/index.ts`)

### Cuándo usar cada API

| Caso de uso | API recomendada |
| --- | --- |
| Arranque de la aplicación / singleton compartido | Llama a `configureLogger(config)` una sola vez al inicio e importa `logger` (o `logger.child({ module })`) en los módulos. |
| Instancia aislada (worker multitenant, CLI, librería) | Llama a `createLogger(config)` para obtener una instancia independiente de `Logger`. |
| Logger seguro a nivel de módulo antes del arranque | Usa `logger.child({ module: '...' })`. Crea un proxy dinámico que adopta la configuración en cuanto se llama a `configureLogger(...)`. |
| Filtrado, muestreo o enriquecimiento antes de emitir | Usa `createLogInterceptor(onLog, options)` y regístralo en la opción `interceptors` o con `logger.use(interceptor)`. |
| Aislamiento en pruebas unitarias | Llama a `resetLogger()` o `silenceLogger()` en los hooks de configuración/limpieza de pruebas. |

### Pipeline de ejecución (`emit`)

Al invocar un método de log (`trace`, `debug`, `info`, `warn`, `error`, `fatal`) en `CoLogger`:

1. **Filtro por nivel:** Retorna de inmediato si `!this.isLevelEnabled(level)`.
2. **Normalización de argumentos:** Admite `(message, context?)`, `(context, message)` y `(error, message?)`.
3. **Marca de tiempo y mezcla de contexto:** Lee `clock()` (`Temporal.Now.instant()` por defecto) y `contextStore?.get()`, luego hace merge superficial `{ ...bindings, ...(ambientContext ?? {}), ...(meta ?? {}) }`. Los metadatos de la llamada sobrescriben el contexto ambiental, que a su vez sobrescribe los bindings heredados o por defecto.
4. **Extracción de campos reservados:** Extrae y sanea `correlationId`, `requestId`, `traceId`, `spanId`, `tenantId` y `userId` (cadenas no vacías tras `trim()`) hacia el nivel superior de `LogRecord` y los elimina de `context`.
5. **Extracción de error:** Si no se pasó un `Error` directamente, inspecciona primero `merged.err` y luego `merged.error` (si es `instanceof Error`), lo promueve a `record.error` y elimina esa clave de `context`.
6. **Saneamiento y serialización:** Sanea `message`, serializa el error con `serializeError(...)` y serializa el resto de metadatos distintos de `undefined` con `serializeValue(...)`.
7. **Cadena de interceptores:** Ejecuta cada interceptor que coincida en orden de registro. Retornar `false` descarta el registro inmediatamente; retornar un objeto reemplaza `currentRecord`; retornar `void`/`undefined` lo mantiene intacto. Si un interceptor lanza un error, se captura y se reporta a `onTransportError` con `interceptor.name ?? "unnamed-interceptor"`.
8. **Despacho a transportes:** Formatea cada registro como máximo una vez por instancia distinta de `LogFormatter` (mediante una caché `Map<LogFormatter, string>`), omite los transportes donde `minLevel !== undefined && !shouldLog(currentRecord.level, transport.minLevel)` y ejecuta `transport.write(currentRecord, formatted)`. Las excepciones lanzadas por un transporte se capturan y se envían a `onTransportError` con `transport.name ?? "unnamed-transport"`.

> **Manejo de errores:** `CoLogger` no propaga excepciones desde llamadas de log, `flush()`, `close()`, interceptores ni transportes. Los rechazos en `flush()`/`close()` (usando `Promise.allSettled`) y los errores síncronos en interceptores o transportes se delegan a `onTransportError(error, name)`. El manejador por defecto de `createLogger` escribe en `process.stderr`:
> `[@co-company/logger] Transport "<name>" failed: <message>\n`

---

## Referencia de API

### Funciones fábrica y singleton

| Función / Constante | Firma | Valor por defecto / Comportamiento |
| --- | --- | --- |
| `createLogger` | `(config?: LoggerConfig) => Logger` | `config = {}` por defecto. Resuelve variables de entorno con `resolveConfigFromEnv(config)`, usa `"development"` como entorno de respaldo, `jsonPreset: "standard"`, `transports: [new ConsoleTransport()]`, `contextStore: defaultLogContext` (salvo que sea `false`), `clock: () => Temporal.Now.instant()`, `level: envPreset.level`, `timestamp: envPreset.timestamp`, `includeHostMetadata: envPreset.includeHostMetadata` y `includeStack: envPreset.includeStack`. Toma `pid` de `process.pid` y `hostname` de `os.hostname()`. Retorna una instancia de `CoLogger`. |
| `getDefaultLogger` | `() => Logger` | Retorna el logger por defecto del proceso, inicializándolo de forma perezosa con `createLogger()`. |
| `configureDefaultLogger` | `(config: LoggerConfig \| Logger) => Logger` | Reemplaza el logger por defecto del proceso. Si `typeof config.info === "function"`, usa `config` directamente como `Logger`; de lo contrario lo crea con `createLogger(config)`. Marca el logger como configurado (`isLoggerConfigured() === true`) y lo retorna. |
| `isLoggerConfigured` | `() => boolean` | Retorna `true` después de llamar a `configureDefaultLogger` / `configureLogger`; `false` inicialmente o tras `resetDefaultLogger` / `resetLogger`. |
| `resetDefaultLogger` | `() => void` | Limpia la instancia por defecto (`null`) y restablece el estado de configuración a `false`. |
| `silenceDefaultLogger` | `() => void` | Ejecuta `getDefaultLogger().silence()`, cambiando el nivel del logger por defecto a `"silent"`. |
| `configureLogger` | Alias de `configureDefaultLogger` | Alias simétrico exportado desde `@co-company/logger`. |
| `getLogger` | Alias de `getDefaultLogger` | Alias simétrico exportado desde `@co-company/logger`. |
| `resetLogger` | Alias de `resetDefaultLogger` | Alias simétrico exportado desde `@co-company/logger`. |
| `silenceLogger` | Alias de `silenceDefaultLogger` | Alias simétrico exportado desde `@co-company/logger`. |
| `logger` | `const logger: Logger` | Proxy global estable creado con `createGlobalLoggerProxy(() => getDefaultLogger())`. Cada getter, método y `.child(...)` resuelve dinámicamente contra el logger global activo. |

### Helpers de interceptores

| Símbolo | Tipo | Firma | Comportamiento |
| --- | --- | --- | --- |
| `createLogInterceptor` | Función | `(onLog: (record: LogRecord) => LogRecord \| false \| void, options?: CustomLogInterceptorOptions) => LogInterceptor` | `options = {}` por defecto. Retorna un `LogInterceptor` omitiendo `name` y `match` cuando son `undefined`. |
| `matchesLogInterceptor` | Función | `(interceptor: LogInterceptor, record: LogRecord) => boolean` | Retorna `true` si no hay `match`; ejecuta funciones matcher con `record`; verifica inclusión si `match` es un array de `LogLevel`; verifica todos los filtros `levels`, `modules` y `services` si `match` es un objeto regla (si falta `record.module` o `record.service`, falla la regla correspondiente). |
| `CustomLogInterceptorOptions` | Interfaz | `{ readonly name?: string \| undefined; readonly match?: LogInterceptorMatcher \| undefined; }` | Opciones aceptadas por `createLogInterceptor`. |

### Clase `CoLogger`

Implementa `Logger`. Logger estructurado independiente del runtime compartido entre Node.js y navegador.

#### Constructor

```ts
new CoLogger(
    runtime: SharedRuntime,
    options?: {
        readonly service?: string | undefined;
        readonly module?: string | undefined;
        readonly bindings?: LogMeta | undefined;
    },
)
```

`options = {}` por defecto. Realiza una copia superficial de `options.bindings` (`{ ...options.bindings }`) o inicializa `{}`. Asigna `runtime.redactor` a la propiedad con símbolo `[INTERNAL_REDACTOR]`.

#### Propiedades

| Propiedad | Tipo | Acceso | Descripción |
| --- | --- | --- | --- |
| `service` | `string \| undefined` | `readonly` | Identificador de servicio de esta instancia. |
| `module` | `string \| undefined` | `readonly` | Identificador de módulo de esta instancia. |
| `level` | `LogLevelWithSilent` | getter | Nivel mínimo actual del runtime compartido. |
| `environment` | `LogEnvironment` | getter | Entorno activo del runtime compartido. |
| `[INTERNAL_REDACTOR]` | `Redactor` | `readonly` | Referencia interna indexada por símbolo al `Redactor` del runtime (el símbolo es interno del módulo y no se exporta desde `@co-company/logger`). |

#### Métodos

| Método | Firma | Retorno | Descripción |
| --- | --- | --- | --- |
| `isLevelEnabled` | `(level: LogLevel)` | `boolean` | Delega en `shouldLog(level, this.runtime.level)`. |
| `setLevel` | `(level: LogLevelWithSilent)` | `void` | Modifica `runtime.level`. Afecta al logger raíz y a todos los hijos que comparten el runtime. |
| `setTransports` | `(transports: readonly LogTransport[])` | `void` | Reemplaza `runtime.transports` por una copia superficial `[...transports]`. Afecta al logger raíz y a todos los hijos. |
| `silence` | `()` | `void` | Asigna `runtime.level = "silent"`. |
| `use` | `(interceptor: LogInterceptor)` | `LogInterceptorDisposer` | Agrega `interceptor` a `runtime.interceptors` y retorna una función `() => void` para eliminarlo. |
| `removeInterceptor` | `(target: LogInterceptor \| string)` | `boolean` | Elimina el primer interceptor que coincida por referencia o por `name` (cuando `target` es `string`). Retorna `true` si lo eliminó o `false` si no existía. |
| `getInterceptors` | `()` | `readonly LogInterceptor[]` | Retorna una copia superficial `[...this.runtime.interceptors]`. |
| `trace` / `debug` / `info` / `warn` / `error` / `fatal` | `(message: string, context?: LogMeta): void`<br>`(context: LogMeta, message: string): void`<br>`(error: Error, message?: string): void` | `void` | Emite un registro estructurado en el nivel correspondiente. Con `(error, message?)`, usa `message` si es una cadena no vacía; si no, `error.message \|\| error.name`. Con `(context, message)` y mensaje no string, usa `""`. |
| `child` | `(bindings: LogMeta & { readonly module?: string; readonly service?: string })` | `Logger` | Crea un nuevo `CoLogger` que comparte el mismo `SharedRuntime`. Sobrescribe `service`/`module` si se indican (de lo contrario hereda) y hace merge superficial de `bindings` sobre los bindings del padre. |
| `flush` | `()` | `Promise<void>` | Espera `transport.flush()` en todos los transportes que lo implementan usando `Promise.allSettled`. Reporta rechazos a `onTransportError`. |
| `close` | `()` | `Promise<void>` | Ejecuta primero `await this.flush()` y después espera `transport.close()` en todos los transportes que lo implementan con `Promise.allSettled`. Reporta rechazos a `onTransportError`. |

> **Runtime compartido en loggers hijos:** Cambiar el nivel (`setLevel`, `silence`), los transportes (`setTransports`) o los interceptores (`use`, `removeInterceptor`) tanto en un padre como en un hijo afecta al runtime compartido de todos los loggers creados desde la misma llamada a `createLogger(...)`.

> **Caché de `.child(...)` en el proxy:** Al llamar `logger.child(bindings)` sobre el proxy global `logger`, el proxy hijo cachea el destino por identidad del logger activo. Cada vez que `configureLogger(...)` reemplaza el logger por defecto, la siguiente invocación reconstruye automáticamente el hijo con los bindings combinados.

### Exportaciones internas del módulo (`src/core/co-logger.ts`)

Estos símbolos se exportan desde `src/core/co-logger.ts` para reutilización interna entre Node.js y navegador, y **no** se reexportan desde `@co-company/logger`:

| Símbolo | Tipo | Notas |
| --- | --- | --- |
| `INTERNAL_REDACTOR` | `const` symbol | `Symbol.for("@co-company/logger/internal-redactor")`. Usado internamente para leer el `Redactor` de un logger. |
| `SharedRuntime` | `interface` | Estado interno compartido entre un `CoLogger` y sus hijos (`project`, `version`, `environment`, `includeHostMetadata`, `pid`, `hostname`, `timestamp`, `jsonPreset`, `defaultFormatter`, `prettyFormatter`, `jsonFormatter`, `redactor`, `serialization`, `transports`, `interceptors`, `contextStore`, `clock`, `onTransportError`, `level`). |
| `createGlobalLoggerProxy` | `function` | `(getActive: () => Logger, childBindings?: LogMeta & { readonly module?: string; readonly service?: string }) => Logger`. Construye el proxy dinámico global usado por `logger`. |

---

### Tipos e interfaces principales (`src/types.ts`)

Los 21 tipos e interfaces siguientes se reexportan desde `@co-company/logger`.

#### Tipos primitivos, uniones y alias

| Tipo | Definición |
| --- | --- |
| `LogLevel` | `"trace" \| "debug" \| "info" \| "warn" \| "error" \| "fatal"` |
| `LogLevelWithSilent` | `LogLevel \| "silent"` |
| `LogEnvironment` | `"development" \| "test" \| "staging" \| "production"` |
| `LogOutputFormat` | `"pretty" \| "json"` |
| `JsonSchemaPreset` | `"standard" \| "gcp" \| "otel"` |
| `TimestampFormat` | `"iso" \| "local" \| "time" \| "epoch" \| "none" \| ((instant: Temporal.Instant) => string)` |
| `ColorMode` | `boolean \| "auto"` |
| `LogMeta` | `Record<string, unknown>` |
| `LogInterceptorDisposer` | `() => void` |
| `LogInterceptorMatcher` | `readonly LogLevel[] \| { readonly levels?: readonly LogLevel[] \| undefined; readonly modules?: readonly string[] \| undefined; readonly services?: readonly string[] \| undefined } \| ((record: LogRecord) => boolean)` |

#### `LoggerConfig`

| Opción | Tipo | Valor por defecto (`createLogger`) | Descripción |
| --- | --- | --- | --- |
| `level` | `LogLevelWithSilent` | `LOG_LEVEL` o nivel del preset (`debug` dev, `silent` test, `info` staging/prod) | Nivel mínimo emitido. |
| `format` | `LogOutputFormat \| LogFormatter` | `LOG_FORMAT` o formato del preset (`pretty` dev, `json` resto) | Formato predefinido o `LogFormatter` personalizado. |
| `jsonPreset` | `JsonSchemaPreset` | `LOG_JSON_PRESET` o `"standard"` | Esquema JSON usado por el formateador JSON integrado. |
| `project` | `string` | `LOG_PROJECT` o `undefined` | Identificador de proyecto/namespace adjunto a los registros. |
| `service` | `string` | `LOG_SERVICE` o `undefined` | Nombre de servicio adjunto a los registros. |
| `module` | `string` | `undefined` | Nombre de módulo por defecto. |
| `version` | `string` | `undefined` | Versión del servicio. |
| `environment` | `LogEnvironment` | `resolveEnvironment()` (respaldo `"development"`) | Entorno destino que determina los valores por defecto. |
| `defaultContext` | `LogMeta` | `undefined` | Metadatos base mezclados en cada registro. |
| `colors` | `ColorMode` | `NO_COLOR`/`LOG_COLORS` o preset (`"auto"` dev, `false` resto) | Modo de colores ANSI para el formateador legible (`pretty`). |
| `timestamp` | `TimestampFormat` | `LOG_TIMESTAMP_FORMAT`; si no, `"iso"` en JSON o el del preset | Estrategia de formateo de marca de tiempo o función personalizada. |
| `includeHostMetadata` | `boolean` | Preset (`false` dev/test, `true` staging/prod) | Cuando es `true`, incluye `pid` y `hostname` en los registros. |
| `transports` | `readonly LogTransport[]` | `[new ConsoleTransport()]` (si se omite o está vacío) | Destinos de salida que reciben los registros. |
| `interceptors` | `readonly LogInterceptor[]` | `[]` | Lista inicial de interceptores antes del formateo/despacho. |
| `redaction` | `RedactionOptions` | Valores por defecto del redactor (`enabled: true`) | Configuración de redacción de seguridad. |
| `serialization` | `SerializationOptions` | Valores por defecto del serializador con `includeStack: envPreset.includeStack` | Límites de serialización y serializador de errores personalizado. |
| `contextStore` | `ContextStoreReader \| false` | `defaultLogContext` | Lector de contexto ambiental, o `false` para desactivar su lectura automática. |
| `clock` | `() => Temporal.Instant` | `() => Temporal.Now.instant()` | Reloj inyectable que devuelve un `Temporal.Instant` (útil en pruebas deterministas). |
| `onTransportError` | `(error: unknown, transportName: string) => void` | Escribe el mensaje en `process.stderr` | Manejador de errores de interceptores, escritura en transportes y rechazos en `flush`/`close`. |

#### `LogRecord`

| Campo | Tipo | Obligatorio | Descripción |
| --- | --- | --- | --- |
| `timestamp` | `Temporal.Instant` | Sí | Instante devuelto por `clock()`. |
| `formattedTimestamp` | `string \| number \| undefined` | Sí | Resultado de `formatTimestamp(timestamp, runtime.timestamp)`. |
| `level` | `LogLevel` | Sí | Nombre del nivel de log. |
| `levelValue` | `number` | Sí | Valor numérico del nivel (`10`–`60`). |
| `severity` | `string` | Sí | Etiqueta de severidad compatible con Cloud/OTel (`DEBUG`, `INFO`, `WARNING`, `ERROR`, `CRITICAL`). |
| `message` | `string` | Sí | Mensaje ya saneado/redactado. |
| `environment` | `LogEnvironment` | Sí | Nombre del entorno activo. |
| `project` | `string` | No | Identificador del proyecto si está configurado. |
| `service` | `string` | No | Nombre del servicio si está definido. |
| `module` | `string` | No | Nombre del módulo si está definido. |
| `version` | `string` | No | Versión del servicio si está configurada. |
| `pid` | `number` | No | ID del proceso cuando `includeHostMetadata` es `true` y `pid` existe. |
| `hostname` | `string` | No | Nombre de host cuando `includeHostMetadata` es `true` y `hostname` existe. |
| `correlationId` | `string` | No | ID de correlación promovido y saneado. |
| `requestId` | `string` | No | ID de solicitud promovido y saneado. |
| `traceId` | `string` | No | ID de traza promovido y saneado. |
| `spanId` | `string` | No | ID de span promovido y saneado. |
| `tenantId` | `string` | No | ID de tenant promovido y saneado. |
| `userId` | `string` | No | ID de usuario promovido y saneado. |
| `context` | `LogMeta` | No | Metadatos restantes serializados (se omite si está vacío). |
| `error` | `SerializedError` | No | Error principal serializado (se omite si no hay error). |

#### `LogContext`

| Campo | Tipo | Obligatorio | Descripción |
| --- | --- | --- | --- |
| `correlationId` | `string` | No | ID de correlación (se promueve al nivel superior de `LogRecord`). |
| `requestId` | `string` | No | ID de solicitud (se promueve al nivel superior de `LogRecord`). |
| `traceId` | `string` | No | ID de traza distribuida (se promueve al nivel superior de `LogRecord`). |
| `spanId` | `string` | No | ID de span distribuido (se promueve al nivel superior de `LogRecord`). |
| `tenantId` | `string` | No | Identificador de tenant (se promueve al nivel superior de `LogRecord`). |
| `userId` | `string` | No | Identificador de usuario (se promueve al nivel superior de `LogRecord`). |
| `sessionId` | `string` | No | ID de sesión (permanece dentro de `record.context`). |
| `[key: string]` | `unknown` | No | Claves de contexto adicionales arbitrarias. |

#### `SerializedError`

| Campo | Tipo | Obligatorio | Descripción |
| --- | --- | --- | --- |
| `name` | `string` | Sí | Nombre del error (`"Error"` si está vacío). |
| `message` | `string` | Sí | Mensaje saneado y truncado. |
| `code` | `string \| number` | No | Código de error si es cadena o número. |
| `statusCode` | `number` | No | `statusCode` (o respaldo `status`) numérico finito del error. |
| `stack` | `string` | No | Stack trace saneado/truncado cuando está habilitado para ese nivel. |
| `cause` | `SerializedError \| unknown` | No | Causa serializada recursivamente (hasta `maxErrorCauseDepth`). |
| `errors` | `readonly unknown[]` | No | Errores internos para `AggregateError` (limitado por `maxArrayLength`). |
| `details` | `unknown` | No | Propiedad `error.details` serializada si está presente. |

#### `LogFormatter`, `LogTransport`, `LogInterceptor`, `ContextStoreReader`

| Interfaz | Miembros |
| --- | --- |
| `LogFormatter` | `format(record: LogRecord): string` |
| `LogTransport` | `readonly name?: string`, `readonly minLevel?: LogLevelWithSilent`, `readonly format?: LogOutputFormat \| LogFormatter`, `write(record: LogRecord, formatted: string): void`, `flush?(): Promise<void> \| void`, `close?(): Promise<void> \| void` |
| `LogInterceptor` | `readonly name?: string \| undefined`, `readonly match?: LogInterceptorMatcher \| undefined`, `onLog(record: LogRecord): LogRecord \| false \| void` |
| `ContextStoreReader` | `get(): LogContext \| undefined` |

#### `RedactionOptions`

| Opción | Tipo | Valor por defecto (`createRedactor`) | Descripción |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `true` | Activa o desactiva toda la redacción y el saneamiento de cadenas. |
| `replacement` | `string` | `"[REDACTED]"` | Texto de reemplazo para valores/secretos redactados. |
| `keys` | `readonly string[]` | `[]` (combinado con `DEFAULT_SENSITIVE_KEYS`) | Nombres exactos adicionales (sin distinción de mayúsculas) a redactar. |
| `keyPatterns` | `readonly RegExp[]` | `[]` (combinado con `DEFAULT_SENSITIVE_KEY_PATTERNS`) | Expresiones regulares adicionales evaluadas contra la clave en minúsculas. |
| `allowKeys` | `readonly string[]` | `[]` | Lista blanca (sin distinción de mayúsculas) que omite la redacción por nombre de clave. |
| `sanitizeStrings` | `boolean` | `true` | Redacta bloques de claves privadas, cabeceras Bearer/Basic, JWT y credenciales en URLs dentro de strings. |
| `redactUrls` | `boolean` | `true` | Redacta credenciales y parámetros de consulta sensibles en URLs y query strings. |
| `redactPiiEmails` | `boolean` | `false` | Enmascara direcciones de correo (`al***@domain.com`). |
| `sanitizeControlChars` | `boolean` | `true` | Elimina secuencias ANSI y caracteres de control; escapa saltos de línea como `\n` salvo que se permitan. |
| `customRedactor` | `(key: string, value: unknown) => unknown` | `undefined` | Sobrescritura personalizada; retornar cualquier valor distinto de `undefined` reemplaza el campo. |

#### `SerializationOptions`

| Opción | Tipo | Valor por defecto (`resolveSerializationOptions`) | Descripción |
| --- | --- | --- | --- |
| `maxDepth` | `number` | `6` | Profundidad máxima de recursión para objetos/arrays anidados. |
| `maxArrayLength` | `number` | `50` | Máximo de elementos serializados en arrays, `Map`, `Set` y `AggregateError.errors`. |
| `maxStringLength` | `number` | `4096` | Longitud máxima de cadena antes de truncar (`stack` usa `maxStringLength * 2`). |
| `includeStack` | `boolean \| "errors-only"` | Preset del entorno (`true` dev/test, `"errors-only"` staging/prod) | Controla la emisión de stack traces (`"errors-only"` los incluye en `"error"` y `"fatal"`). |
| `maxErrorCauseDepth` | `number` | `4` | Profundidad máxima en cadenas de `error.cause`. |
| `errorSerializer` | `(error: Error) => SerializedError` | `undefined` | Función personalizada que reemplaza la serialización de errores integrada. |

---

## Ejemplos

### 1. Inicio rápido: configurar una vez e importar `logger` en todas partes

```ts
// src/bootstrap.ts
import { configureLogger, logger } from '@co-company/logger';

configureLogger({
    project: 'commerce-platform',
    service: 'orders-api',
    version: '2.4.0',
    level: 'info',
});

logger.info('Servicio iniciado', { port: 3000 });
```

```ts
// src/modules/orders/order-service.ts
import { logger } from '@co-company/logger';

// Seguro al nivel superior del módulo incluso antes de ejecutar bootstrap.ts:
// el proxy dinámico adopta project, service, level y transports más adelante.
const log = logger.child({ module: 'OrderService' });

export function submitOrder(orderId: string, totalCents: number): void {
    // Mensaje primero, metadatos después
    log.info('Enviando pedido', { orderId, totalCents });

    // Metadatos primero, mensaje después (firma equivalente)
    log.debug({ orderId, stage: 'validation' }, 'Validando inventario');
}
```

### 2. Manejo de errores y composición de loggers hijos

```ts
import { createLogger, type LogMeta } from '@co-company/logger';

const apiLogger = createLogger({
    service: 'billing-worker',
    environment: 'production',
    defaultContext: { region: 'us-east-1' },
});

const invoiceLog = apiLogger.child({ module: 'InvoiceProcessor', tenantId: 'tenant-42' });

export async function processInvoice(invoiceId: string): Promise<void> {
    try {
        throw new Error('Timeout en la pasarela de pago');
    } catch (cause) {
        const err = new Error('No se pudo cobrar la factura', { cause });

        // Sobrecarga 3: instancia Error directa con mensaje opcional
        invoiceLog.error(err, 'Fallo al cobrar factura');

        // Promoción de metadatos: `err` / `error` dentro de meta también pasa a record.error
        const meta: LogMeta = { invoiceId, err };
        invoiceLog.warn('Reintentando cobro más tarde', meta);
    }
}

// El cierre ordenado hace flush y cierra todos los transportes
await apiLogger.close();
```

### 3. Interceptores: filtrado, muestreo y enriquecimiento de registros

```ts
import {
    createLogger,
    createLogInterceptor,
    matchesLogInterceptor,
    type LogRecord,
} from '@co-company/logger';

const healthCheckFilter = createLogInterceptor(
    (record) => {
        if (record.context?.path === '/healthz') {
            return false; // Descarta ruido de health checks
        }
    },
    {
        name: 'drop-healthz',
        match: { levels: ['debug', 'info'], modules: ['HttpRouter'] },
    },
);

const enrichWithAuditFlag = createLogInterceptor(
    (record: LogRecord) => ({
        ...record,
        context: {
            ...(record.context ?? {}),
            auditedAt: Temporal.Now.instant().toString(),
        },
    }),
    {
        name: 'audit-tagger',
        match: ['error', 'fatal'],
    },
);

const appLog = createLogger({
    service: 'auth-api',
    interceptors: [healthCheckFilter],
});

// Agregar y retirar dinámicamente un interceptor
const disposeAudit = appLog.use(enrichWithAuditFlag);

// Evaluar el matcher manualmente si se necesita
const sampleRecord: LogRecord = {
    timestamp: Temporal.Now.instant(),
    formattedTimestamp: Temporal.Now.instant().toString(),
    level: 'info',
    levelValue: 30,
    severity: 'INFO',
    message: 'GET /healthz',
    environment: 'development',
    module: 'HttpRouter',
};
const matched = matchesLogInterceptor(healthCheckFilter, sampleRecord); // true

// Limpieza mediante disposer o por nombre
disposeAudit();
appLog.removeInterceptor('drop-healthz');
```

### 4. Pruebas unitarias aisladas con reloj `Temporal` determinista y `resetLogger`

```ts
import {
    configureLogger,
    isLoggerConfigured,
    logger,
    MemoryTransport,
    resetLogger,
    silenceLogger,
} from '@co-company/logger';

const fixedInstant = Temporal.Instant.from('2026-12-31T18:00:00Z');
const memory = new MemoryTransport();

configureLogger({
    service: 'test-service',
    level: 'debug',
    transports: [memory],
    contextStore: false,
    clock: () => fixedInstant,
    onTransportError: (err, transportName) => {
        throw new Error(`El transporte ${transportName} falló: ${String(err)}`);
    },
});

console.assert(isLoggerConfigured() === true);
logger.info('Evento determinista', { userId: 'usr-99' });

// Silenciar temporalmente sin reemplazar la instancia
silenceLogger();
logger.error('Este registro no se guardará');

// Restablecer el singleton entre pruebas
resetLogger();
console.assert(isLoggerConfigured() === false);
```
