# `src/core/` — Motor central del logger y fábricas para Node.js

Esta carpeta contiene el núcleo de ejecución de `@co-company/logger`:

- **`co-logger.ts`**: implementación agnóstica al runtime (`CoLogger`) compartida entre Node.js y navegador, junto con la interfaz interna `SharedRuntime`.
- **`logger.ts`**: fábrica `createLogger` para Node.js (con lectura de variables de entorno, `AsyncLocalStorage`, `pid`, `hostname` y `ConsoleTransport`) más las funciones del singleton global del proceso.

---

## 1. `SharedRuntime` (`co-logger.ts`)

Objeto de estado compartido por un `CoLogger` raíz y todos sus loggers hijos (`.child()`). Gracias a esta estructura compartida, cambiar el nivel (`.setLevel()`, `.silence()`) o los transportes (`.setTransports()`) en cualquier instancia actualiza inmediatamente a toda la jerarquía.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `project` | `string \| undefined` | `undefined` | Nombre del proyecto/namespace emitido en cada registro. |
| `version` | `string \| undefined` | `undefined` | Versión de la aplicación emitida en cada registro. |
| `environment` | `LogEnvironment` | *(requerido)* | Entorno lógico (`development`, `test`, `staging`, `production`). |
| `includeHostMetadata` | `boolean` | *(requerido)* | Determina si se incluyen `pid` y `hostname` en el `LogRecord`. |
| `pid` | `number \| undefined` | `process.pid` (Node) / `undefined` (browser) | Identificador del proceso del sistema operativo. |
| `hostname` | `string \| undefined` | `os.hostname()` (Node) / `undefined` (browser) | Nombre del host donde corre el proceso. |
| `timestamp` | `TimestampFormat` | *(requerido)* | Estrategia de formateo de `Temporal.Instant`. |
| `jsonPreset` | `JsonSchemaPreset` | `"standard"` | Esquema JSON activo (`"standard"`, `"gcp"`, `"otel"`). |
| `defaultFormatter` | `LogFormatter` | *(requerido)* | Formateador usado por transportes que no especifican su propio `format`. |
| `prettyFormatter` | `LogFormatter` | *(requerido)* | Instancia de formateador legible cuando un transporte solicita `"pretty"`. |
| `jsonFormatter` | `LogFormatter` | *(requerido)* | Instancia de formateador JSON cuando un transporte solicita `"json"`. |
| `redactor` | `Redactor` | *(requerido)* | Motor de redacción y sanitización aplicado a mensajes, contexto y errores. |
| `serialization` | `ResolvedSerializationOptions` | *(requerido)* | Opciones resueltas de serialización segura y truncado. |
| `transports` | `readonly LogTransport[]` | *(requerido)* | Lista mutable de transportes activos (reemplazable vía `setTransports`). |
| `contextStore` | `ContextStoreReader \| undefined` | `defaultLogContext` (Node) / `undefined` (browser) | Fuente de contexto ambiental combinada en cada emisión. |
| `clock` | `() => Temporal.Instant` | `() => Temporal.Now.instant()` | Función proveedora de marca temporal. |
| `onTransportError` | `(error: unknown, transportName: string) => void` | Escribe en `stderr` (Node) / no-op (browser) | Manejador seguro ante errores lanzados por `transport.write`. |
| `level` | `LogLevelWithSilent` | *(requerido)* | Nivel mínimo mutable compartido por toda la familia del logger. |

---

## 2. `CoLogger` (`co-logger.ts` y re-exportada en `logger.ts`)

Clase principal que implementa la interfaz `Logger`. Normaliza las sobrecargas de llamada, fusiona `bindings` + `contextStore` + metadatos de la llamada, promueve claves reservadas (`correlationId`, `requestId`, `traceId`, `spanId`, `tenantId`, `userId`) al nivel superior del `LogRecord`, extrae errores (`err`, `error` o primer argumento `Error`), redacta, serializa y despacha a cada transporte cacheando el formateo por instancia de `LogFormatter`.

### Constructor

```ts
new CoLogger(runtime, options?)
```

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `runtime` | `SharedRuntime` | *(requerido)* | Runtime compartido con formateadores, redactor, transportes y nivel. |
| `options` | `{ service?: string; module?: string; bindings?: LogMeta }` | `{}` | Metadatos de ámbito específicos de esta instancia. |
| `options.service` | `string \| undefined` | `undefined` | Nombre del servicio para esta instancia. |
| `options.module` | `string \| undefined` | `undefined` | Nombre del módulo para esta instancia. |
| `options.bindings` | `LogMeta \| undefined` | `{}` | Metadatos fijos heredables por loggers hijos. |

### Propiedades y métodos de `CoLogger`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `service` | `string \| undefined` | `options.service` | Servicio asociado a la instancia. |
| `module` | `string \| undefined` | `options.module` | Módulo asociado a la instancia. |
| `level` *(getter)* | `LogLevelWithSilent` | `runtime.level` | Nivel mínimo vigente del runtime. |
| `environment` *(getter)* | `LogEnvironment` | `runtime.environment` | Entorno vigente del runtime. |
| `isLevelEnabled(level)` | `(level: LogLevel) => boolean` | — | Evalúa si `level` supera el umbral actual mediante `shouldLog`. |
| `setLevel(level)` | `(level: LogLevelWithSilent) => void` | — | Cambia el nivel de emisión en el `runtime` compartido. |
| `setTransports(transports)` | `(transports: readonly LogTransport[]) => void` | — | Sustituye la lista de transportes activos haciendo copia defensiva. |
| `silence()` | `() => void` | — | Pone `runtime.level = "silent"`. |
| `use(interceptor)` | `(interceptor: LogInterceptor) => LogInterceptorDisposer` | — | Registra un interceptor dinámico (`onLog(record) => LogRecord \| false \| void`) y devuelve una función `eject()` para removerlo. |
| `removeInterceptor(target)` / `getInterceptors()` | `(target: LogInterceptor \| string) => boolean` / `() => readonly LogInterceptor[]` | — | Elimina por referencia/nombre o inspecciona los interceptores activos. |
| `trace` / `debug` / `info` / `warn` / `error` / `fatal` | `(msg, ctx?) \| (ctx, msg) \| (err, msg?)` | — | Emite un registro en el nivel indicado si está habilitado. |
| `child(bindings)` | `(bindings: LogMeta & { module?: string; service?: string }) => Logger` | — | Crea un nuevo `CoLogger` con el mismo `runtime`, combinando `bindings` y permitiendo sobrescribir `service` y/o `module`. |
| `flush()` | `() => Promise<void>` | — | Ejecuta `transport.flush()` en paralelo (`Promise.allSettled`) en los transportes que lo soporten. |
| `close()` | `() => Promise<void>` | — | Ejecuta `flush()` y luego `transport.close()` en paralelo en todos los transportes. |

### Singleton global (`logger`, `configureLogger`, `getLogger`, `isLoggerConfigured`, `resetLogger`, `createLogInterceptor`)

Además de `configureDefaultLogger` / `getDefaultLogger` / `silenceDefaultLogger`, `logger.ts` exporta:
- **`logger`**: proxy singleton estable seguro para importar en cualquier archivo (incluso `logger.child({ module })` a nivel de módulo antes de ejecutar `configureLogger(...)` en `root.ts`).
- **`configureLogger(config)`**, **`getLogger()`**, **`isLoggerConfigured()`**, **`resetLogger()`** y **`silenceLogger()`**.
- **`createLogInterceptor(onLog, options?)`**: fábrica para enriquecer, transformar o descartar (`return false`) registros antes de formatearlos y enviarlos a los transportes.

---

## 3. `createLogger(config?)` (`logger.ts`)

Fábrica recomendada para crear un logger completo en Node.js. Resuelve automáticamente variables de entorno con `resolveConfigFromEnv(config)`, inicializa `prettyFormatter`, `jsonFormatter`, `redactor`, `serialization`, adjunta `process.pid`, `os.hostname()`, `defaultLogContext` y usa `ConsoleTransport` por defecto.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `config` | `LoggerConfig` | `{}` | Configuración opcional del logger (ver tabla completa de `LoggerConfig` en `src/README.md`). |

**Retorno:** `Logger` (instancia de `CoLogger`).

```ts
import { createLogger, ConsoleTransport, MemoryTransport } from "@co-company/logger";

const memory = new MemoryTransport({ minLevel: "warn" }); // Captura solo warn+

const logger = createLogger({
    project: "co-core", // Namespace del proyecto
    service: "inventory-api", // Servicio emisor
    module: "stock", // Módulo inicial
    version: "1.2.0", // Versión desplegada
    environment: "development", // Preset development (pretty + local timestamp)
    level: "debug", // Emite desde debug
    format: "pretty", // Salida legible en consola
    colors: "auto", // Autodetección TTY / NO_COLOR / CI
    timestamp: "local", // Fecha/hora local generada con Temporal
    includeHostMetadata: true, // Añade pid y hostname
    defaultContext: { warehouse: "BOG-01" }, // Metadato fijo en cada log
    transports: [
        new ConsoleTransport({ stderrForErrors: true }), // Salida principal a consola
        memory, // Segundo destino filtrado por nivel
    ],
    clock: () => Temporal.Now.instant(), // Reloj Temporal explícito
});

// Logger hijo: hereda warehouse="BOG-01" y cambia el módulo
const syncLogger = logger.child({ module: "erp-sync", jobId: "sync-42" });

// Las 3 formas de invocación soportadas:
syncLogger.info("Sincronización iniciada", { batchSize: 250 }); // (mensaje, contexto)
syncLogger.debug({ attempt: 1 }, "Consultando ERP externo"); // (contexto, mensaje)
syncLogger.error(new Error("Timeout al conectar con ERP"), "Fallo en lote"); // (Error, mensaje?)

// Control dinámico compartido entre padre e hijo
logger.setLevel("error");
syncLogger.info("Omitido porque el nivel ahora es error");

await logger.close();
```

---

## 4. Singleton de proceso: `getDefaultLogger`, `configureDefaultLogger`, `silenceDefaultLogger` (`logger.ts`)

### `getDefaultLogger()`

Devuelve el logger global único del proceso Node.js, creándolo de forma perezosa con `createLogger()` la primera vez que se llama.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| *(sin parámetros)* | — | — | Retorna la instancia global compartida del proceso. |

**Retorno:** `Logger`.

### `configureDefaultLogger(config)`

Reemplaza o reconfigura el logger global del proceso. Si recibe una instancia que implementa `Logger` (detectada mediante `typeof config.info === "function"`), la usa directamente; si recibe un `LoggerConfig`, invoca `createLogger(config)`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `config` | `LoggerConfig \| Logger` | *(requerido)* | Configuración o instancia `Logger` que pasará a ser el logger por defecto. |

**Retorno:** `Logger`.

### `silenceDefaultLogger()`

Silencia de inmediato el logger global del proceso llamando a `getDefaultLogger().silence()`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| *(sin parámetros)* | — | — | Pone el logger por defecto en nivel `"silent"`. |

**Retorno:** `void`.

```ts
import {
    configureDefaultLogger,
    getDefaultLogger,
    silenceDefaultLogger,
} from "@co-company/logger";

// 1. Configura el singleton al arrancar el servidor
configureDefaultLogger({
    service: "auth-service", // Servicio principal
    environment: "production", // JSON + ISO + host metadata
    level: "info", // Nivel inicial
    jsonPreset: "standard", // Esquema JSON estándar
});

// 2. Recupera y usa el singleton desde cualquier módulo
const log = getDefaultLogger();
log.info("Servidor listo", { port: 3000 });

// 3. Silencia el logger global (por ejemplo, en teardown o pruebas)
silenceDefaultLogger();
```
