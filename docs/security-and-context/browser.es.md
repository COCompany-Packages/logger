> **Idioma:** [English](./browser.md) | **Español** · [README del paquete](../../README.es.md)

# Logger para Navegador

```ts
import {
    browserLogger,
    configureBrowserLogger,
    configureDefaultBrowserLogger,
    createBrowserLogger,
    getBrowserLogger,
    getDefaultBrowserLogger,
    isBrowserLoggerConfigured,
    logger,
    resetBrowserLogger,
    resetDefaultBrowserLogger,
    silenceBrowserLogger,
    silenceDefaultBrowserLogger,
    BrowserConsoleTransport,
    CallbackTransport,
    CoLogger,
    createJsonFormatter,
    createLogInterceptor,
    createPrettyFormatter,
    createRedactor,
    matchesLogInterceptor,
    MemoryTransport,
    type BrowserConsoleSink,
    type BrowserConsoleTransportOptions,
    type BrowserLoggerConfig,
    type CallbackTransportOptions,
    type CustomLogInterceptorOptions,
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
    type MemoryLogEntry,
    type MemoryTransportOptions,
} from "@co-company/logger/browser";
```

## Descripción general

`@co-company/logger/browser` es el punto de entrada sin dependencias de Node.js para navegadores, Web Workers, runtimes edge, entornos SSR y aplicaciones Angular >= 22. Ofrece logging estructurado con redacción automática, marcas de tiempo TC39 `Temporal`, interceptores, control externo de nivel/silenciado y transportes seguros para el navegador.

Úsalo cuando necesites:

- Logging estructurado y redactado en aplicaciones cliente sin arrastrar `node:async_hooks`, `node:fs` ni `process`.
- Un singleton estable tipo proxy (`browserLogger` / `logger`) para que librerías o componentes creen loggers `.child(...)` al nivel de módulo antes de que el arranque invoque `configureBrowserLogger(...)`.
- Logging compatible con SSR y modo *zoneless* (sin globales exclusivos de Node, sin parcheo de zonas y con `contextStore` opcional).
- Transportes intercambiables (`BrowserConsoleTransport`, `CallbackTransport`, `MemoryTransport`) para consola DevTools, colectores remotos de telemetría o aserciones en pruebas unitarias.

> **Nota sobre Angular >= 22:** Este punto de entrada no tiene dependencias de Node.js y funciona de manera segura durante SSR, hidratación y detección de cambios *zoneless* en Angular. Para los helpers de inyección de dependencias de Angular, consulta el subpaquete `@co-company/logger/angular`.

---

## Referencia de API

### Funciones principales y singletons

| Símbolo | Tipo | Firma / Tipo | Descripción |
| --- | --- | --- | --- |
| `createBrowserLogger` | `function` | `(config?: BrowserLoggerConfig) => Logger` | Crea una instancia aislada de `Logger` segura para navegador con redacción, reloj `Temporal`, formateadores y transportes. |
| `getDefaultBrowserLogger` | `function` | `() => Logger` | Devuelve el singleton compartido del logger de navegador. Si aún no existe, crea uno con `{ level: "warn" }`. |
| `configureDefaultBrowserLogger` | `function` | `(config: BrowserLoggerConfig \| Logger) => Logger` | Configura o reemplaza el singleton compartido y marca la bandera de configuración como `true`. Comprueba `typeof (config as Logger).info === "function"` para aceptar tanto una instancia `Logger` como un `BrowserLoggerConfig`. |
| `isBrowserLoggerConfigured` | `function` | `() => boolean` | Devuelve `true` si se llamó a `configureBrowserLogger(...)` / `configureDefaultBrowserLogger(...)` desde el inicio o el último reinicio. |
| `resetDefaultBrowserLogger` | `function` | `() => void` | Limpia la instancia compartida y restablece la bandera de configuración a `false` (útil en pruebas). |
| `silenceDefaultBrowserLogger` | `function` | `() => void` | Llama inmediatamente a `.silence()` sobre el logger compartido activo (cambia el nivel a `"silent"`). |
| `configureBrowserLogger` | `const` | Alias de `configureDefaultBrowserLogger` | Alias corto. |
| `getBrowserLogger` | `const` | Alias de `getDefaultBrowserLogger` | Alias corto. |
| `resetBrowserLogger` | `const` | Alias de `resetDefaultBrowserLogger` | Alias corto. |
| `silenceBrowserLogger` | `const` | Alias de `silenceDefaultBrowserLogger` | Alias corto. |
| `browserLogger` | `const` | `Logger` | Fachada proxy global estable que delega dinámicamente en `getDefaultBrowserLogger()`. Los `.child(...)` creados a nivel de módulo adoptan automáticamente cualquier llamada posterior a `configureBrowserLogger(...)`. |
| `logger` | `const` | `Logger` | Alias de `browserLogger` en `@co-company/logger/browser`. |

**Errores lanzados:** Ninguna de las fábricas o funciones singleton de navegador lanza errores de forma intencional. Los errores lanzados dentro de interceptores o métodos `write`, `flush` o `close` de los transportes se capturan y se envían a `onTransportError(error, name)` (por defecto una función vacía `() => undefined`).

### Tipo: `BrowserLoggerConfig`

```ts
export type BrowserLoggerConfig = Omit<LoggerConfig, "includeHostMetadata"> & {
    readonly sink?: BrowserConsoleSink;
    readonly passStructuredMeta?: boolean;
};
```

`createBrowserLogger` **no** lee `process.env`. Todos los valores predeterminados se resuelven únicamente desde `config` y `ENVIRONMENT_PRESETS[environment]`:

| Opción | Tipo | Predeterminado | Descripción |
| --- | --- | --- | --- |
| `environment` | `LogEnvironment` | `"development"` | Selecciona los presets de `level` e `includeStack` (`development`: `"debug"` / `true`; `test`: `"silent"` / `true`; `staging`: `"info"` / `"errors-only"`; `production`: `"info"` / `"errors-only"`). |
| `level` | `LogLevelWithSilent` | `ENVIRONMENT_PRESETS[environment].level` | Nivel mínimo emitido (`"trace" \| "debug" \| "info" \| "warn" \| "error" \| "fatal" \| "silent"`). Nota: `getDefaultBrowserLogger()` crea su instancia inicial con `{ level: "warn" }`. |
| `format` | `LogOutputFormat \| LogFormatter` | `"pretty"` | `"pretty"`, `"json"` o un objeto `LogFormatter` personalizado. |
| `jsonPreset` | `JsonSchemaPreset` | `"standard"` | Esquema JSON de salida (`"standard" \| "gcp" \| "otel"`). |
| `project` | `string` | `undefined` | Identificador de proyecto incluido en los registros. |
| `service` | `string` | `undefined` | Identificador de servicio incluido en los registros. |
| `module` | `string` | `undefined` | Identificador de módulo incluido en los registros. |
| `version` | `string` | `undefined` | Versión de la aplicación incluida en los registros. |
| `defaultContext` | `LogMeta` | `undefined` | Enlaces estáticos combinados en cada registro del logger raíz (y heredados por `.child(...)`). |
| `colors` | `ColorMode` | `false` | Configuración de color pasada al formateador pretty interno. |
| `timestamp` | `TimestampFormat` | `"iso"` si `format === "json"`, si no `"time"` | Formato de marca de tiempo (`"iso" \| "local" \| "time" \| "epoch" \| "none" \| ((instant: Temporal.Instant) => string)`). Nota: los `LogFormatter` personalizados usan `"time"` por defecto. |
| `transports` | `readonly LogTransport[]` | `[new BrowserConsoleTransport(...)]` | Cuando se omite o está vacío (`[]`), crea un único `BrowserConsoleTransport` usando `sink` y `passStructuredMeta`. |
| `sink` | `BrowserConsoleSink` | `globalThis.console` | Sink de consola de conveniencia pasado al `BrowserConsoleTransport` predeterminado. Se ignora cuando se pasan `transports` personalizados. |
| `passStructuredMeta` | `boolean` | `false` | Bandera de conveniencia para el `BrowserConsoleTransport` predeterminado que pasa `record.context` y `record.error` como argumentos adicionales en DevTools. Se ignora cuando se pasan `transports` personalizados. |
| `interceptors` | `readonly LogInterceptor[]` | `[]` | Interceptores iniciales ejecutados antes de formatear y despachar. |
| `redaction` | `RedactionOptions` | `{}` (todo activo excepto `redactPiiEmails`) | Opciones de redacción enviadas a `createRedactor(...)`. |
| `serialization` | `SerializationOptions` | `{ maxDepth: 6, maxArrayLength: 50, maxStringLength: 4096, maxErrorCauseDepth: 4, includeStack: preset.includeStack }` | Límites de serialización de objetos y errores. |
| `contextStore` | `ContextStoreReader \| false` | `undefined` | Lector opcional de contexto ambiental; pasar `false` lo desactiva explícitamente. |
| `clock` | `() => Temporal.Instant` | `() => Temporal.Now.instant()` | Función de reloj que provee marcas de tiempo TC39 `Temporal.Instant`. |
| `onTransportError` | `(error: unknown, transportName: string) => void` | `() => undefined` | Hook de error invocado cuando un interceptor o transporte lanza o rechaza. |

> **Metadatos de host:** `includeHostMetadata` se omite en `BrowserLoggerConfig` y se fuerza a `false` (`pid` y `hostname` son siempre `undefined`).

### Símbolos de runtime reexportados

| Símbolo | Tipo | Opciones / Predeterminados | Descripción |
| --- | --- | --- | --- |
| `BrowserConsoleTransport` | `class` | `name = "browser-console"`, `minLevel?`, `format?`, `passStructuredMeta = false`, `sink = globalThis.console` | Transporte de consola DevTools que enruta `trace`/`debug` → `sink.debug ?? sink.log`, `info` → `sink.info ?? sink.log`, `warn` → `sink.warn ?? sink.log`, `error`/`fatal` → `sink.error ?? sink.log`. |
| `CallbackTransport` | `class` | `name = "callback"`, `onLog` (requerido), `minLevel?`, `format?`, `onFlush?`, `onClose?` | Adaptador que reenvía `(record, formatted)` a un callback arbitrario (colectores HTTP, Sentry, Datadog, Loki, OpenTelemetry, etc.). |
| `MemoryTransport` | `class` | `name = "memory"`, `minLevel?`, `format?`, `maxEntries = 1000` (truncado, mínimo `0`; valores no finitos vuelven a `1000`) | Transporte en buffer circular con getters de copia superficial `entries`, `records`, `lines` y método `clear()`. |
| `CoLogger` | `class` | `new CoLogger(runtime, options?)` | Implementación central de `Logger` agnóstica del runtime compartida por Node.js y navegador. |
| `createJsonFormatter` | `function` | `options?: { preset?: "standard" \| "gcp" \| "otel"; space?: number }` (`preset` predeterminado `"standard"`) | Construye un `LogFormatter` JSON respaldado por `safeJsonStringify`. |
| `createPrettyFormatter` | `function` | `options?: { colors?: ColorMode; shortIds?: boolean; showService?: boolean; showTimestamp?: boolean }` (`shortIds`, `showService`, `showTimestamp` predeterminados `true`) | Construye un `LogFormatter` legible para humanos. |
| `createRedactor` | `function` | `options?: RedactionOptions` | Crea una instancia de `Redactor` (ver [Seguridad y redacción](./security.es.md)). |
| `createLogInterceptor` | `function` | `(onLog, options?: { name?: string; match?: LogInterceptorMatcher }) => LogInterceptor` | Fábrica auxiliar para construir un `LogInterceptor`. Devuelve un nuevo `LogRecord` para transformar, `false` para descartar o `void`/`undefined` para mantener sin cambios. |
| `matchesLogInterceptor` | `function` | `(interceptor: LogInterceptor, record: LogRecord) => boolean` | Evalúa si la regla `match` de un interceptor aplica a un `LogRecord`. |

### Tipos reexportados

| Tipo | Clase | Forma / Miembros clave |
| --- | --- | --- |
| `BrowserConsoleSink` | `interface` | Métodos opcionales: `debug`, `info`, `warn`, `error`, `log` (todos `(...args: unknown[]) => void`). |
| `BrowserConsoleTransportOptions` | `interface` | `name?`, `minLevel?`, `format?`, `passStructuredMeta?`, `sink?`. |
| `CallbackTransportOptions` | `interface` | `name?`, `minLevel?`, `format?`, `onLog` (requerido), `onFlush?`, `onClose?`. |
| `MemoryLogEntry` | `interface` | `{ readonly record: LogRecord; readonly formatted: string }`. |
| `MemoryTransportOptions` | `interface` | `name?`, `minLevel?`, `format?`, `maxEntries?`. |
| `CustomLogInterceptorOptions` | `interface` | `{ readonly name?: string; readonly match?: LogInterceptorMatcher }`. |
| `LogEnvironment` | `type` | `"development" \| "test" \| "staging" \| "production"`. |
| `LogLevel` | `type` | `"trace" \| "debug" \| "info" \| "warn" \| "error" \| "fatal"`. |
| `LogLevelWithSilent` | `type` | `LogLevel \| "silent"`. |
| `LogOutputFormat` | `type` | `"pretty" \| "json"`. |
| `LogMeta` | `type` | `Record<string, unknown>`. |
| `LogFormatter` | `interface` | `{ format(record: LogRecord): string }`. |
| `LogTransport` | `interface` | `name?`, `minLevel?`, `format?`, `write(record, formatted)`, `flush?()`, `close?()`. |
| `LogInterceptorMatcher` | `type` | `readonly LogLevel[] \| { levels?; modules?; services? } \| ((record: LogRecord) => boolean)`. |
| `LogInterceptorDisposer` | `type` | `() => void`. |
| `LogInterceptor` | `interface` | `name?`, `match?`, `onLog(record): LogRecord \| false \| void`. |
| `LogRecord` | `interface` | `timestamp` (`Temporal.Instant`), `formattedTimestamp`, `level`, `levelValue`, `severity`, `message`, `environment`, más opcionales `project`, `service`, `module`, `version`, `pid`, `hostname`, `correlationId`, `requestId`, `traceId`, `spanId`, `tenantId`, `userId`, `context`, `error`. |
| `LoggerConfig` | `interface` | Contrato completo de configuración del logger (incluye `includeHostMetadata`, omitido en `BrowserLoggerConfig`). |
| `Logger` | `interface` | Propiedades `level`, `service`, `module`, `environment`; control `isLevelEnabled`, `setLevel`, `setTransports`, `silence`, `use`, `removeInterceptor`, `getInterceptors`, `child`, `flush`, `close`; emisión `trace`, `debug`, `info`, `warn`, `error`, `fatal` (cada uno sobrecargado para `(message, context?)`, `(context, message)` y `(error, message?)`). |

---

## Ejemplos

### Inicio rápido: Configuración del singleton y logger hijo a nivel de módulo

```ts
// features/cart/cart.logger.ts
import { browserLogger } from "@co-company/logger/browser";

// Seguro crearlo antes de ejecutar configureBrowserLogger() — el proxy se resuelve dinámicamente
export const cartLogger = browserLogger.child({ module: "cart" });
```

```ts
// main.ts
import {
    configureBrowserLogger,
    isBrowserLoggerConfigured,
} from "@co-company/logger/browser";
import { cartLogger } from "./features/cart/cart.logger.js";

if (!isBrowserLoggerConfigured()) {
    configureBrowserLogger({
        project: "storefront",
        service: "web-app",
        environment: "development",
        level: "debug",
        passStructuredMeta: true,
        redaction: {
            redactPiiEmails: true,
        },
    });
}

cartLogger.info("Producto agregado al carrito", {
    sku: "CO-4012",
    addedAt: Temporal.Now.instant().toString(),
});
```

### Pipeline multitransporte: Consola + colector remoto por lotes

```ts
import {
    BrowserConsoleTransport,
    CallbackTransport,
    createBrowserLogger,
    createJsonFormatter,
    createLogInterceptor,
    type LogRecord,
} from "@co-company/logger/browser";

const queue: string[] = [];

async function flushToCollector(): Promise<void> {
    if (queue.length === 0) return;
    const batch = queue.splice(0, queue.length);
    await fetch("/api/client-logs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            sentAt: Temporal.Now.instant().toString(),
            entries: batch.map((line) => JSON.parse(line)),
        }),
    });
}

const dropVerboseHealth = createLogInterceptor(
    (record: LogRecord) => {
        if (record.message.includes("/health")) {
            return false;
        }
        return {
            ...record,
            context: {
                ...(record.context ?? {}),
                clientZone: Temporal.Now.timeZoneId(),
            },
        };
    },
    { name: "enrich-and-filter", match: ["debug", "info", "warn", "error", "fatal"] },
);

const appLogger = createBrowserLogger({
    service: "studio-web",
    environment: "production",
    format: "json",
    jsonPreset: "otel",
    interceptors: [dropVerboseHealth],
    transports: [
        new BrowserConsoleTransport({
            minLevel: "warn",
            format: "pretty",
            passStructuredMeta: true,
        }),
        new CallbackTransport({
            name: "remote-collector",
            minLevel: "info",
            format: createJsonFormatter({ preset: "standard" }),
            onLog: (_record, formatted) => {
                queue.push(formatted);
            },
            onFlush: flushToCollector,
        }),
    ],
    onTransportError: (error, transportName) => {
        console.error(`[logger:${transportName}]`, error);
    },
});

appLogger.error(new Error("WebSocket desconectado"), "Transmisión en tiempo real interrumpida");
await appLogger.flush();
```

### Pruebas unitarias con `MemoryTransport`, sink personalizado y reinicio del singleton

```ts
import {
    configureBrowserLogger,
    createBrowserLogger,
    getBrowserLogger,
    MemoryTransport,
    resetBrowserLogger,
    silenceBrowserLogger,
    type BrowserConsoleSink,
} from "@co-company/logger/browser";

// Reloj Temporal determinista para aserciones repetibles
const fixedInstant = Temporal.Instant.from("2026-12-31T18:00:00Z");
const memory = new MemoryTransport({ maxEntries: 50, format: "json" });
const capturedWarnings: unknown[][] = [];

const testSink: BrowserConsoleSink = {
    warn: (...args) => capturedWarnings.push(args),
};

// Instancia aislada con sink personalizado
const customLogger = createBrowserLogger({
    level: "warn",
    sink: testSink,
    clock: () => fixedInstant,
});
customLogger.warn("Cuota baja disponible", { remaining: 5 });

// Ciclo de vida del singleton en pruebas
configureBrowserLogger({
    level: "debug",
    transports: [memory],
    clock: () => fixedInstant,
});
getBrowserLogger().info("Sesión restaurada", {
    date: Temporal.PlainDate.from("2026-12-31").toString(),
});

console.log(memory.records.length); // 1
console.log(memory.lines[0]); // Cadena JSON con timestamp "2026-12-31T18:00:00Z"

silenceBrowserLogger();
getBrowserLogger().error("Suprimido tras silence()");
console.log(memory.records.length); // sigue siendo 1

memory.clear();
resetBrowserLogger();
```

### Patrón de uso en SSR y *zoneless*

```ts
import { createBrowserLogger, MemoryTransport } from "@co-company/logger/browser";

// Seguro tanto durante SSR como durante la hidratación en cliente:
// - Sin importaciones node:*
// - No depende de window, document ni Zone.js
// - Desactiva AsyncLocalStorage explícitamente con contextStore: false
export function createComponentLogger(component: string, isBrowser: boolean) {
    const buffer = isBrowser ? undefined : new MemoryTransport({ maxEntries: 200 });

    return createBrowserLogger({
        service: "portal-ui",
        module: component,
        environment: isBrowser ? "production" : "staging",
        contextStore: false,
        ...(buffer ? { transports: [buffer] } : {}),
        clock: () => Temporal.Now.instant(),
    });
}
```

---

## Véase también

- [Seguridad y redacción](./security.es.md) — Listas de claves, patrones regex, limpieza de URLs y `customRedactor`.
- [Propagación de contexto](./context.es.md) — Almacén de contexto basado en `AsyncLocalStorage` para Node.js (uso en servidor/SSR Node).
