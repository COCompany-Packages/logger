# `src/transports/` — Transportes de salida

Esta carpeta implementa el submódulo `@co-company/logger/transports`, con todos los transportes integrados que implementan la interfaz `LogTransport`:

- **`index.ts`**: archivo *barrel* que re-exporta todos los transportes y sus interfaces de opciones.
- **`console.ts`**: `ConsoleTransport` — salida a `process.stdout` y `process.stderr` en Node.js.
- **`stream.ts`**: `StreamTransport` — escritura en cualquier `Writable` de Node.js.
- **`file.ts`**: `FileTransport` y `RotatingFileTransport` — escritura síncrona en disco y rotación automática por tamaño.
- **`memory.ts`**: `MemoryTransport` — buffer circular en memoria para pruebas unitarias y diagnósticos.
- **`browser.ts`**: `BrowserConsoleTransport` — salida controlada para DevTools de navegador sin dependencias `node:*`.
- **`callback.ts`**: `CallbackTransport` — adaptador genérico para integrar destinos externos (Datadog, Loki, Sentry, OTel, colas, HTTP).

---

## 1. `index.ts` — Re-exportaciones

Exporta desde `@co-company/logger/transports`:
- `ConsoleTransport`, `ConsoleTransportOptions`
- `StreamTransport`, `StreamTransportOptions`
- `MemoryTransport`, `MemoryLogEntry`, `MemoryTransportOptions`
- `FileTransport`, `FileTransportOptions`, `RotatingFileTransport`, `RotatingFileTransportOptions`
- `BrowserConsoleTransport`, `BrowserConsoleSink`, `BrowserConsoleTransportOptions`
- `CallbackTransport`, `CallbackTransportOptions`

---

## 2. `ConsoleTransport` (`console.ts`)

Escribe registros formateados en `stdout` y (por defecto) redirige los niveles `"error"` y `"fatal"` hacia `stderr`, asegurando siempre un salto de línea `\n` al final.

### `ConsoleTransportOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `name` | `string \| undefined` | `"console"` | Nombre identificador del transporte. |
| `minLevel` | `LogLevelWithSilent \| undefined` | `undefined` (hereda nivel del logger) | Nivel mínimo aceptado por este transporte. |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | `undefined` (hereda formato del logger) | Formato específico para la salida de consola. |
| `stderrForErrors` | `boolean \| undefined` | `true` | Si es `true`, escribe `error` y `fatal` en `stderr` y el resto en `stdout`; si es `false`, todo va a `stdout`. |
| `stdout` | `{ write(chunk: string): unknown } \| undefined` | `process.stdout` | Flujo destino para logs no críticos (útil para inyectar mocks en tests). |
| `stderr` | `{ write(chunk: string): unknown } \| undefined` | `process.stderr` | Flujo destino para `error` y `fatal` cuando `stderrForErrors` es `true`. |

### Métodos de `ConsoleTransport`

- `write(record: LogRecord, formatted: string): void`: agrega `\n` si falta y escribe en `stderr` o `stdout`.

```ts
import { createLogger } from "@co-company/logger";
import { ConsoleTransport, type ConsoleTransportOptions } from "@co-company/logger/transports";

const consoleOptions: ConsoleTransportOptions = {
    name: "stdout-console", // Nombre reportado si ocurre un error de transporte
    minLevel: "info", // Ignora trace y debug aunque el logger esté en debug
    format: "pretty", // Fuerza formato legible en consola
    stderrForErrors: true, // error y fatal -> process.stderr; info y warn -> process.stdout
};

const logger = createLogger({
    level: "debug",
    transports: [new ConsoleTransport(consoleOptions)],
});

logger.info("Aplicación iniciada");
logger.error("Error de conexión con caché");
```

---

## 3. `StreamTransport` (`stream.ts`)

Escribe registros formateados (con salto de línea garantizado) en cualquier flujo `Writable` compatible (archivos `fs.createWriteStream`, sockets, `PassThrough`, etc.).

### `StreamTransportOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `name` | `string \| undefined` | `"stream"` | Nombre identificador del transporte. |
| `stream` | `Pick<Writable, "write"> & Partial<Pick<Writable, "end">>` | *(requerido)* | Stream destino donde se escriben las líneas. |
| `minLevel` | `LogLevelWithSilent \| undefined` | `undefined` (hereda nivel del logger) | Nivel mínimo aceptado por este transporte. |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | `undefined` (hereda formato del logger) | Formato específico para el stream. |
| `closeStreamOnClose` | `boolean \| undefined` | `false` | Si es `true`, al invocar `logger.close()` llama a `stream.end()` y espera su finalización. |

### Métodos de `StreamTransport`

- `write(_record: LogRecord, formatted: string): void`: escribe la línea en `stream`.
- `close(): Promise<void>`: si `closeStreamOnClose` es `true` y existe `stream.end`, cierra ordenadamente el stream.

```ts
import { createWriteStream } from "node:fs";
import { createLogger } from "@co-company/logger";
import { StreamTransport, type StreamTransportOptions } from "@co-company/logger/transports";

const writeStream = createWriteStream("./logs/stream.ndjson", { flags: "a" });

const streamOptions: StreamTransportOptions = {
    name: "ndjson-stream", // Identificador del transporte
    stream: writeStream, // Writable de Node.js
    minLevel: "info", // Registra desde info en adelante
    format: "json", // Emite JSON estructurado
    closeStreamOnClose: true, // Cierra writeStream automáticamente al llamar logger.close()
};

const logger = createLogger({ transports: [new StreamTransport(streamOptions)] });
logger.info("Evento escrito por stream", { emittedAt: Temporal.Now.instant().toString() });
await logger.close();
```

---

## 4. `FileTransport` y `RotatingFileTransport` (`file.ts`)

### `FileTransport`

Agrega líneas de log de forma síncrona (`appendFileSync` en UTF-8) al archivo indicado, creando el directorio padre automáticamente si no existe. Por defecto fuerza el formato `"json"`.

#### `FileTransportOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `name` | `string \| undefined` | `"file"` | Nombre identificador del transporte. |
| `filePath` | `string` | *(requerido)* | Ruta absoluta o relativa del archivo de logs. |
| `minLevel` | `LogLevelWithSilent \| undefined` | `undefined` (hereda nivel del logger) | Nivel mínimo de escritura en archivo. |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | `"json"` | Formato de salida; en archivos por defecto es JSON aunque el logger use `pretty`. |
| `ensureDirectory` | `boolean \| undefined` | `true` | Si es `true`, crea el directorio padre con `mkdirSync(..., { recursive: true })` antes del primer `write`. |

### `RotatingFileTransport`

Extiende `FileTransport` añadiendo rotación automática basada en tamaño en bytes (`app.log` → `app.log.1` → `app.log.2` ... hasta `maxFiles`, eliminando el archivo más antiguo cuando se excede el límite).

#### `RotatingFileTransportOptions` (extiende `FileTransportOptions`)

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `name` | `string \| undefined` | `"rotating-file"` | Nombre identificador del transporte. |
| `filePath` | `string` | *(requerido)* | Ruta del archivo activo principal (los rotados reciben sufijos `.1`, `.2`, ..., `.N`). |
| `minLevel` | `LogLevelWithSilent \| undefined` | `undefined` | Nivel mínimo de escritura. |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | `"json"` | Formato de salida en disco. |
| `ensureDirectory` | `boolean \| undefined` | `true` | Crea automáticamente el directorio padre si falta. |
| `maxSizeBytes` | `number \| undefined` | `10 * 1024 * 1024` (10 MiB) | Tamaño máximo en bytes del archivo activo antes de rotarlo. |
| `maxFiles` | `number \| undefined` | `5` (mínimo forzado: `1`) | Cantidad máxima de archivos históricos rotados a conservar. |

```ts
import { createLogger } from "@co-company/logger";
import {
    FileTransport,
    RotatingFileTransport,
    type FileTransportOptions,
    type RotatingFileTransportOptions,
} from "@co-company/logger/transports";

const auditOptions: FileTransportOptions = {
    name: "audit-file", // Transporte simple de auditoría
    filePath: "./logs/audit.ndjson", // Archivo destino
    minLevel: "warn", // Solo advertencias y errores
    format: "json", // Formato NDJSON
    ensureDirectory: true, // Crea ./logs si no existe
};

const rotatingOptions: RotatingFileTransportOptions = {
    name: "app-rotating", // Transporte con rotación por tamaño
    filePath: "./logs/app.log", // Archivo activo; rota a app.log.1 .. app.log.7
    minLevel: "info", // Emite desde info
    format: "json", // Formato JSON
    ensureDirectory: true, // Crea carpeta automáticamente
    maxSizeBytes: 5 * 1024 * 1024, // Rota al superar 5 MiB
    maxFiles: 7, // Conserva hasta 7 archivos históricos
};

const logger = createLogger({
    service: "billing-api",
    transports: [new FileTransport(auditOptions), new RotatingFileTransport(rotatingOptions)],
});

logger.info("Ciclo de facturación completado");
logger.warn("Reintento de cobro programado", { invoiceId: "INV-2026-01" });
```

---

## 5. `MemoryTransport` (`memory.ts`)

Buffer circular (*ring-buffer*) en memoria que almacena pares `{ record, formatted }`, descartando la entrada más antigua cuando alcanza `maxEntries`. Ideal para pruebas unitarias, aserciones y paneles de diagnóstico.

### `MemoryLogEntry`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `record` | `LogRecord` | *(requerido)* | Registro estructurado completo tal como fue emitido. |
| `formatted` | `string` | *(requerido)* | Cadena generada por el formateador correspondiente. |

### `MemoryTransportOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `name` | `string \| undefined` | `"memory"` | Nombre identificador del transporte. |
| `minLevel` | `LogLevelWithSilent \| undefined` | `undefined` (hereda nivel del logger) | Nivel mínimo capturado en memoria. |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | `undefined` (hereda formato del logger) | Formato aplicado al campo `formatted` de cada entrada. |
| `maxEntries` | `number \| undefined` | `1000` | Capacidad máxima del buffer circular; al superarla elimina la entrada más vieja (`shift`). |

### Propiedades y métodos de `MemoryTransport`

- `write(record: LogRecord, formatted: string): void`: agrega la entrada respetando `maxEntries`.
- `entries` *(getter)*: `readonly MemoryLogEntry[]` — lista completa de pares `{ record, formatted }`.
- `records` *(getter)*: `readonly LogRecord[]` — lista de registros estructurados.
- `lines` *(getter)*: `readonly string[]` — lista de cadenas ya formateadas.
- `clear(): void`: vacía el buffer en memoria.

```ts
import { createLogger } from "@co-company/logger";
import { MemoryTransport, type MemoryTransportOptions } from "@co-company/logger/transports";

const memoryOptions: MemoryTransportOptions = {
    name: "unit-test-memory", // Identificador del transporte
    minLevel: "debug", // Captura desde debug
    format: "json", // Guarda líneas JSON en memory.lines
    maxEntries: 200, // Mantiene hasta 200 registros recientes
};

const memory = new MemoryTransport(memoryOptions);
const logger = createLogger({ level: "debug", transports: [memory] });

logger.info("Usuario creado", { userId: "usr-101" });

console.log(memory.records[0]?.userId); // "usr-101"
console.log(memory.lines[0]); // Cadena JSON formateada
console.log(memory.entries.length); // 1

memory.clear(); // Reinicia el buffer entre tests
```

---

## 6. `BrowserConsoleTransport` (`browser.ts`)

Transporte compatible con navegadores y Web Workers (cero imports `node:*`) que mapea los niveles al método equivalente de `console`:
- `trace` / `debug` → `sink.debug` (fallback `sink.log`)
- `info` → `sink.info` (fallback `sink.log`)
- `warn` → `sink.warn` (fallback `sink.log`)
- `error` / `fatal` → `sink.error` (fallback `sink.log`)

### `BrowserConsoleSink`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `debug` | `((...args: unknown[]) => void) \| undefined` | `globalThis.console.debug` | Método destino para `trace` y `debug`. |
| `info` | `((...args: unknown[]) => void) \| undefined` | `globalThis.console.info` | Método destino para `info`. |
| `warn` | `((...args: unknown[]) => void) \| undefined` | `globalThis.console.warn` | Método destino para `warn`. |
| `error` | `((...args: unknown[]) => void) \| undefined` | `globalThis.console.error` | Método destino para `error` y `fatal`. |
| `log` | `((...args: unknown[]) => void) \| undefined` | `globalThis.console.log` | Método de respaldo si algún método específico no existe en el `sink`. |

### `BrowserConsoleTransportOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `name` | `string \| undefined` | `"browser-console"` | Nombre identificador del transporte. |
| `minLevel` | `LogLevelWithSilent \| undefined` | `undefined` (hereda nivel del logger) | Nivel mínimo aceptado. |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | `undefined` (hereda formato del logger) | Formato usado para el primer argumento pasado a DevTools. |
| `passStructuredMeta` | `boolean \| undefined` | `false` | Cuando es `true`, pasa `record.context` y `record.error` como argumentos adicionales inspeccionables en DevTools. |
| `sink` | `BrowserConsoleSink \| undefined` | `globalThis.console` | Consola destino personalizada (útil para interceptar o testear la salida). |

```ts
import { createBrowserLogger } from "@co-company/logger/browser";
import {
    BrowserConsoleTransport,
    type BrowserConsoleTransportOptions,
} from "@co-company/logger/transports";

const browserOptions: BrowserConsoleTransportOptions = {
    name: "devtools", // Nombre del transporte
    minLevel: "debug", // Emite desde debug
    format: "pretty", // Texto legible para la consola
    passStructuredMeta: true, // Adjunta context y error como objetos expandibles
    sink: globalThis.console, // Consola nativa del navegador
};

const logger = createBrowserLogger({
    service: "storefront-ui",
    transports: [new BrowserConsoleTransport(browserOptions)],
});

logger.info("Carrito actualizado", { itemCount: 3, currency: "USD" });
```

---

## 7. `CallbackTransport` (`callback.ts`)

Transporte genérico basado en callbacks que permite conectar cualquier plataforma de observabilidad o cola de mensajería (Datadog, Grafana Loki, Sentry, OpenTelemetry Collector, webhooks HTTP) respetando además los ciclos `flush()` y `close()`.

### `CallbackTransportOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `name` | `string \| undefined` | `"callback"` | Nombre identificador del transporte. |
| `minLevel` | `LogLevelWithSilent \| undefined` | `undefined` (hereda nivel del logger) | Nivel mínimo de registros enviados al callback. |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | `undefined` (hereda formato del logger) | Formato aplicado antes de invocar `onLog`. |
| `onLog` | `(record: LogRecord, formatted: string) => void` | *(requerido)* | Función ejecutada en cada escritura con el `LogRecord` y su versión formateada. |
| `onFlush` | `(() => Promise<void> \| void) \| undefined` | `undefined` | Hook ejecutado al llamar a `logger.flush()` (ideal para enviar lotes acumulados). |
| `onClose` | `(() => Promise<void> \| void) \| undefined` | `undefined` | Hook ejecutado al llamar a `logger.close()` (para cerrar clientes/sockets). |

### Métodos de `CallbackTransport`

- `write(record: LogRecord, formatted: string): void`: invoca `onLog(record, formatted)`.
- `flush(): Promise<void>`: espera a `onFlush?.()`.
- `close(): Promise<void>`: espera a `onClose?.()`.

```ts
import { createLogger } from "@co-company/logger";
import { CallbackTransport, type CallbackTransportOptions } from "@co-company/logger/transports";

const pendingBatch: string[] = [];

const callbackOptions: CallbackTransportOptions = {
    name: "loki-batcher", // Nombre identificador del transporte
    minLevel: "warn", // Envía solo warn, error y fatal al colector remoto
    format: "json", // Pre-formatea cada registro en JSON
    onLog: (_record, formatted) => {
        pendingBatch.push(formatted); // Acumula líneas para envío por lote
    },
    onFlush: async () => {
        if (pendingBatch.length === 0) return;
        const payload = pendingBatch.splice(0, pendingBatch.length).join("\n");
        // Aquí se enviaría `payload` al endpoint de observabilidad
        void payload;
    },
    onClose: async () => {
        pendingBatch.length = 0; // Limpia recursos internos al cerrar el servicio
    },
};

const logger = createLogger({
    service: "gateway-api",
    transports: [new CallbackTransport(callbackOptions)],
});

logger.warn("Límite de tasa alcanzado", { clientId: "partner-9", at: Temporal.Now.instant().toString() });
await logger.close(); // Ejecuta onFlush y luego onClose automáticamente
```
