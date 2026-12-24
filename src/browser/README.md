# `src/browser/` — Entrypoint para navegadores, Web Workers y SSR

Esta carpeta implementa el submódulo `@co-company/logger/browser` (`index.ts`), diseñado con **cero dependencias de módulos `node:*`** para ejecutarse de forma segura en navegadores modernos, Web Workers, entornos Edge, SSR y aplicaciones Angular.

---

## 1. `BrowserLoggerConfig`

Tipo de configuración para `createBrowserLogger` y `configureDefaultBrowserLogger`. Hereda todas las propiedades de `LoggerConfig` excepto `includeHostMetadata` (no aplicable en navegador), y añade atajos para configurar el `BrowserConsoleTransport` por defecto.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `level` | `LogLevelWithSilent \| undefined` | Según `ENVIRONMENT_PRESETS[environment].level` (`"debug"` en dev) | Nivel mínimo de emisión del logger. |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | `"pretty"` (sin colores) | Formato por defecto (`"pretty"`, `"json"` o formateador personalizado). |
| `jsonPreset` | `JsonSchemaPreset \| undefined` | `"standard"` | Esquema JSON usado si `format` es `"json"` o algún transporte usa JSON. |
| `project` | `string \| undefined` | `undefined` | Nombre del proyecto o aplicación raíz. |
| `service` | `string \| undefined` | `undefined` | Nombre del servicio o aplicación frontend. |
| `module` | `string \| undefined` | `undefined` | Módulo o vista inicial. |
| `version` | `string \| undefined` | `undefined` | Versión del bundle frontend. |
| `environment` | `LogEnvironment \| undefined` | `"development"` | Entorno lógico; determina defaults de `level` e `includeStack`. |
| `defaultContext` | `LogMeta \| undefined` | `{}` | Metadatos estáticos adjuntos a todos los logs. |
| `colors` | `ColorMode \| undefined` | `false` | Control de códigos ANSI en `pretty` (desactivado por defecto para DevTools limpio). |
| `timestamp` | `TimestampFormat \| undefined` | `"iso"` si `format === "json"`, si no `"time"` | Formato de marca temporal `Temporal`. |
| `transports` | `readonly LogTransport[] \| undefined` | `[new BrowserConsoleTransport(...)]` | Lista de transportes; si se omite o está vacía usa `BrowserConsoleTransport`. |
| `redaction` | `RedactionOptions \| undefined` | `{}` (redacción activa por defecto) | Opciones del motor de enmascaramiento de secretos y PII. |
| `serialization` | `SerializationOptions \| undefined` | `{}` (con `includeStack` según entorno) | Límites de profundidad, longitud y serialización de errores. |
| `contextStore` | `ContextStoreReader \| false \| undefined` | `undefined` | Lector de contexto opcional (no usa `AsyncLocalStorage` en navegador). |
| `clock` | `(() => Temporal.Instant) \| undefined` | `() => Temporal.Now.instant()` | Proveedor de instante `Temporal` (inyectable para tests). |
| `onTransportError` | `((error: unknown, transportName: string) => void) \| undefined` | `() => undefined` (no-op) | Callback invocado si falla algún transporte. |
| `sink` | `BrowserConsoleSink \| undefined` | `globalThis.console` | Atajo para sustituir la consola destino del `BrowserConsoleTransport` por defecto. |
| `passStructuredMeta` | `boolean \| undefined` | `false` | Si es `true`, pasa `record.context` y `record.error` como argumentos extra a DevTools. |

---

## 2. `createBrowserLogger(config?)`

Fábrica principal que crea un `Logger` seguro para navegador con redacción automática, timestamps TC39 `Temporal`, control externo de nivel/silencio y transportes intercambiables.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `config` | `BrowserLoggerConfig` | `{}` | Configuración opcional del logger de navegador. |

**Retorno:** `Logger` (instancia de `CoLogger`).

```ts
import {
    createBrowserLogger,
    BrowserConsoleTransport,
    CallbackTransport,
    type BrowserLoggerConfig,
} from "@co-company/logger/browser";

const config: BrowserLoggerConfig = {
    project: "co-web", // Proyecto frontend
    service: "portal-clientes", // Identificador de la app
    module: "auth-flow", // Submódulo inicial
    version: "2.3.1", // Versión publicada del frontend
    environment: "production", // Nivel por defecto "info", stack solo en error/fatal
    level: "warn", // Sobrescribe nivel mínimo a "warn"
    format: "pretty", // Salida legible en consola del navegador
    colors: false, // Sin secuencias ANSI en DevTools
    timestamp: "time", // Muestra solo HH:mm:ss.SSS
    defaultContext: { appChannel: "web" }, // Metadato fijo en cada registro
    passStructuredMeta: true, // Adjunta objetos estructurados expandibles en DevTools
    redaction: {
        enabled: true, // Redacta tokens, passwords y URLs sensibles
        redactPiiEmails: true, // Oculta correos electrónicos
    },
    transports: [
        new BrowserConsoleTransport({ passStructuredMeta: true }), // Salida a DevTools
        new CallbackTransport({
            name: "remote-beacon", // Envía errores críticos a un endpoint de telemetría
            minLevel: "error",
            format: "json",
            onLog: (_record, formatted) => {
                navigator.sendBeacon("/api/client-logs", formatted);
            },
        }),
    ],
};

const logger = createBrowserLogger(config);
logger.warn("Sesión próxima a expirar", { expiresInSec: 120 });
```

---

## 3. Singleton del navegador: `getDefaultBrowserLogger`, `configureDefaultBrowserLogger`, `silenceDefaultBrowserLogger`

Permiten compartir una instancia global del logger en toda la aplicación cliente y controlarla externamente (por ejemplo, silenciarla desde la consola o reconfigurarla al iniciar la app).

### `getDefaultBrowserLogger()`

Devuelve la instancia singleton del logger de navegador. Si todavía no existe, la inicializa de forma perezosa con `createBrowserLogger({ level: "warn" })`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| *(sin parámetros)* | — | — | Devuelve o inicializa el logger global de navegador. |

**Retorno:** `Logger`.

### `configureDefaultBrowserLogger(config)`

Reemplaza o reconfigura el singleton del navegador. Si recibe un objeto con método `.info` (una instancia `Logger` existente), la adopta directamente; en caso contrario, crea una nueva instancia mediante `createBrowserLogger(config)`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `config` | `BrowserLoggerConfig \| Logger` | *(requerido)* | Nueva configuración o instancia `Logger` ya construida. |

**Retorno:** `Logger` (la nueva instancia global activa).

### `silenceDefaultBrowserLogger()`

Silencia inmediatamente el logger global de navegador ejecutando `.silence()` sobre `getDefaultBrowserLogger()`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| *(sin parámetros)* | — | — | Cambia el nivel del singleton de navegador a `"silent"`. |

**Retorno:** `void`.

```ts
import {
    configureDefaultBrowserLogger,
    getDefaultBrowserLogger,
    silenceDefaultBrowserLogger,
    MemoryTransport,
} from "@co-company/logger/browser";

const buffer = new MemoryTransport({ maxEntries: 100 }); // Almacena los últimos 100 logs en memoria

// 1. Reconfigura el singleton al arrancar la aplicación
configureDefaultBrowserLogger({
    service: "web-dashboard", // Nombre del servicio
    environment: "development", // Entorno local
    level: "debug", // Emite desde debug en adelante
    transports: [buffer], // Redirige a memoria para diagnóstico
    clock: () => Temporal.Now.instant(), // Reloj Temporal nativo
});

// 2. Uso desde cualquier módulo sin pasar dependencias manualmente
const log = getDefaultBrowserLogger();
log.debug("Estado inicial hidratado", { widgets: 4 });

// 3. Silenciamiento externo inmediato (p. ej. al desactivar diagnósticos)
silenceDefaultBrowserLogger();
log.error("Este registro no se emitirá porque el logger está silenciado");
```

---

## 4. Re-exportaciones incluidas en `@co-company/logger/browser`

Para evitar que aplicaciones frontend importen accidentalmente el entrypoint raíz de Node.js, `src/browser/index.ts` re-exporta los bloques compatibles con navegador:

- **Clases y fábricas**: `CoLogger`, `BrowserConsoleTransport`, `CallbackTransport`, `MemoryTransport`, `createJsonFormatter`, `createPrettyFormatter`, `createRedactor`.
- **Tipos**: `BrowserConsoleSink`, `BrowserConsoleTransportOptions`, `CallbackTransportOptions`, `MemoryLogEntry`, `MemoryTransportOptions`, `LogEnvironment`, `LogFormatter`, `Logger`, `LoggerConfig`, `LogLevel`, `LogLevelWithSilent`, `LogMeta`, `LogOutputFormat`, `LogRecord`, `LogTransport`.
