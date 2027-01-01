> **Idioma:** [English](./compat.md) | **Español** · [README del paquete](../../README.es.md)

# Adaptadores de compatibilidad

```ts
import {
    createLegacyMediaLogger,
    createPinoCompatLogger,
    type LegacyMediaLogger,
    type PinoCompatLogger,
} from "@co-company/logger/adapters/compat";
```

## Descripción general

La subruta de adaptadores de compatibilidad expone fábricas ligeras y sin sobrecarga que adaptan una instancia `Logger` de `@co-company/logger` a dos contratos de llamada heredados utilizados durante migraciones progresivas:

1. **`LegacyMediaLogger`** (`createLegacyMediaLogger`): coincide con el contrato `Logger` de 4 niveles del Media Server (`debug`, `info`, `warn`, `error`) con firma `(message, context?)`.
2. **`PinoCompatLogger`** (`createPinoCompatLogger`): coincide con la convención de llamada de 6 niveles de Pino con objeto primero (`logger.info("msg")`, `logger.info({ field: 1 }, "msg")`, `logger.error({ err }, "msg")` y `logger.child({ module: "..." })`) preservando la propagación de contexto `AsyncLocalStorage` en los *child loggers*.

Ambos adaptadores delegan cada llamada directamente al `Logger` subyacente, por lo que la redacción, las marcas de tiempo `Temporal`, la serialización, los interceptores, los transportes y los campos de `LogContextStore` permanecen completamente activos.

### Cuándo usarlo

- Estás migrando de forma incremental un código base de Media Server y quieres que los módulos que esperan `{ debug, info, warn, error }` sigan funcionando sin cambios.
- Estás migrando una API escrita para Pino (orden de argumentos `(obj, msg)` o `(msg)`) y quieres conservar los sitios de llamada —y mantener vivos los `correlationId` de `AsyncLocalStorage` a través de `.child(...)`— sin una reescritura masiva.
- Quieres restringir las operaciones disponibles para módulos heredados (por ejemplo, omitiendo `setLevel`, `silence`, `setTransports`, `flush` o `close`).

---

## Referencia de la API

### Símbolos exportados (`@co-company/logger/adapters/compat`)

| Símbolo | Tipo | Resumen |
| :--- | :--- | :--- |
| `LegacyMediaLogger` | `interface` | Contrato de logger de 4 niveles del Media Server (`debug`, `info`, `warn`, `error`). |
| `createLegacyMediaLogger` | `function` | Envuelve un `Logger` como `LegacyMediaLogger`. |
| `PinoCompatLogger` | `interface` | Contrato de logger estilo Pino de 6 niveles con `.child(bindings)` recursivo. |
| `createPinoCompatLogger` | `function` | Envuelve un `Logger` como `PinoCompatLogger`. |

---

### `LegacyMediaLogger`

Interfaz de compatibilidad que coincide con el contrato `Logger` existente del Media Server (`debug`, `info`, `warn`, `error`) para una adopción progresiva sin fricción.

| Método | Firma | Descripción |
| :--- | :--- | :--- |
| `debug` | `(message: string, context?: Record<string, unknown>) => void` | Reenvía directamente a `logger.debug(message, context)`. |
| `info` | `(message: string, context?: Record<string, unknown>) => void` | Reenvía directamente a `logger.info(message, context)`. |
| `warn` | `(message: string, context?: Record<string, unknown>) => void` | Reenvía directamente a `logger.warn(message, context)`. |
| `error` | `(message: string, context?: Record<string, unknown>) => void` | Reenvía directamente a `logger.error(message, context)`. |

> Nota: `trace`, `fatal`, `child`, los métodos de ciclo de vida (`flush`, `close`) y los métodos de mutación (`setLevel`, `silence`, `setTransports`, `use`) se omiten intencionalmente de `LegacyMediaLogger`.

---

### `createLegacyMediaLogger(logger)`

```ts
export function createLegacyMediaLogger(logger: Logger): LegacyMediaLogger;
```

#### Parámetros

| Parámetro | Tipo | Descripción |
| :--- | :--- | :--- |
| `logger` | `Logger` | Instancia subyacente de `@co-company/logger` (incluidos *child loggers* o el proxy global `logger`). |

#### Valor de retorno

Devuelve un objeto `LegacyMediaLogger` que reenvía `debug`, `info`, `warn` y `error` al método correspondiente de `logger`.

#### Errores lanzados

Ninguno lanzado directamente por el adaptador.

---

### `PinoCompatLogger`

Interfaz de compatibilidad que coincide con las convenciones de llamada de Pino:
- `logger.info("message")`
- `logger.info({ field: 1 }, "message")`
- `logger.error({ err }, "message")`
- `logger.child({ module: "..." })` (preservando el contexto de `AsyncLocalStorage`)

| Método | Firma | Descripción |
| :--- | :--- | :--- |
| `trace` | `(objOrMsg: LogMeta \| string, msg?: string) => void` | Registra con nivel `"trace"` usando el orden de argumentos de Pino. |
| `debug` | `(objOrMsg: LogMeta \| string, msg?: string) => void` | Registra con nivel `"debug"` usando el orden de argumentos de Pino. |
| `info` | `(objOrMsg: LogMeta \| string, msg?: string) => void` | Registra con nivel `"info"` usando el orden de argumentos de Pino. |
| `warn` | `(objOrMsg: LogMeta \| string, msg?: string) => void` | Registra con nivel `"warn"` usando el orden de argumentos de Pino. |
| `error` | `(objOrMsg: LogMeta \| string, msg?: string) => void` | Registra con nivel `"error"` usando el orden de argumentos de Pino. |
| `fatal` | `(objOrMsg: LogMeta \| string, msg?: string) => void` | Registra con nivel `"fatal"` usando el orden de argumentos de Pino. |
| `child` | `(bindings: LogMeta) => PinoCompatLogger` | Invoca `logger.child(bindings)` y envuelve el resultado en un nuevo `PinoCompatLogger`. |

---

### `createPinoCompatLogger(logger)`

```ts
export function createPinoCompatLogger(logger: Logger): PinoCompatLogger;
```

#### Parámetros

| Parámetro | Tipo | Descripción |
| :--- | :--- | :--- |
| `logger` | `Logger` | Instancia subyacente de `@co-company/logger` (incluidos *child loggers* o el proxy global `logger`). |

#### Valor de retorno

Devuelve un `PinoCompatLogger` cuyos métodos de nivel despachan así:
- Si `typeof objOrMsg === "string"`, llama a `logger[level](objOrMsg)` (nota: en esta rama se ignora cualquier segundo argumento `msg`).
- De lo contrario, llama a `logger[level](objOrMsg, msg ?? "")` (si `msg` se omite, usa `""`).
- `child(bindings)` devuelve `createPinoCompatLogger(logger.child(bindings))`.

#### Errores lanzados

Ninguno lanzado directamente por el adaptador.

---

## Ejemplos

### 1. Inicio rápido: envolver el logger global para ambos contratos

```ts
import { configureLogger, logger } from "@co-company/logger";
import {
    createLegacyMediaLogger,
    createPinoCompatLogger,
} from "@co-company/logger/adapters/compat";

configureLogger({
    service: "platform",
    level: "debug",
    format: "json",
});

// Contrato Media Server: (message, context?)
const mediaLog = createLegacyMediaLogger(logger.child({ module: "ingest" }));
mediaLog.info("Publicador RTMP conectado", {
    mount: "/live/ch1",
    connectedAt: Temporal.Now.instant().toString(),
});

// Contrato Pino: (msg) o (obj, msg)
const pinoLog = createPinoCompatLogger(logger.child({ module: "api" }));
pinoLog.info("API iniciada");
pinoLog.info({ port: 3000, startedOn: Temporal.Now.plainDateISO().toString() }, "Escuchando");
```

### 2. Redacción automática de secretos a través de `LegacyMediaLogger`

Como `createLegacyMediaLogger` delega directamente en `Logger`, las reglas integradas de redacción siguen protegiendo los secretos que pasan los módulos heredados.

```ts
import { createLogger, MemoryTransport } from "@co-company/logger";
import { createLegacyMediaLogger, type LegacyMediaLogger } from "@co-company/logger/adapters/compat";

function authenticateStream(log: LegacyMediaLogger, mount: string, pass: string): void {
    // El sitio de llamada heredado espera (message, context?)
    log.warn("Audio stream_auth rechazado", {
        mount,
        pass, // redactado automáticamente a "[REDACTED]"
        rejectedAt: Temporal.Now.zonedDateTimeISO("UTC").toString(),
    });
}

const memory = new MemoryTransport();
const core = createLogger({
    level: "debug",
    service: "media-server",
    format: "json",
    transports: [memory],
});

authenticateStream(createLegacyMediaLogger(core), "/live/ch1", "s3cr3t-password");
```

### 3. Registro de errores estilo Pino y child loggers con `AsyncLocalStorage`

Los *child loggers* devueltos por `pinoCompat.child(...)` conservan compatibilidad con Pino mientras heredan automáticamente los campos activos de `AsyncLocalStorage` como `correlationId`.

```ts
import { createLogger, MemoryTransport, runWithLogContext } from "@co-company/logger";
import { createPinoCompatLogger, type PinoCompatLogger } from "@co-company/logger/adapters/compat";

async function processJob(log: PinoCompatLogger, jobId: string): Promise<void> {
    const jobLog = log.child({ module: "worker" });
    jobLog.info({ jobId, startedAt: Temporal.Now.instant().toString() }, "Procesando tarea");

    try {
        throw new Error("Transcode exited with code 1");
    } catch (err) {
        // CoLogger extrae `err` hacia `record.error` y lo elimina de `context`
        jobLog.error({ err, jobId }, "Tarea fallida");
    }
}

const memory = new MemoryTransport();
const core = createLogger({
    level: "debug",
    service: "media-api",
    format: "json",
    transports: [memory],
});

const pinoCompat = createPinoCompatLogger(core);

await runWithLogContext({ correlationId: "33333333-3333-3333-3333-333333333333" }, async () => {
    await processJob(pinoCompat, "job-42");
});
```

### 4. Patrón de migración progresiva entre archivos

Exporta los adaptadores ya envueltos desde un único módulo para que los archivos heredados solo necesiten cambiar el `import`.

```ts
// src/logging.ts
import { logger } from "@co-company/logger";
import {
    createLegacyMediaLogger,
    createPinoCompatLogger,
} from "@co-company/logger/adapters/compat";

export const legacyMediaLogger = createLegacyMediaLogger(logger);
export const pinoLogger = createPinoCompatLogger(logger);
```

```ts
// src/legacy-handler.ts
import { pinoLogger } from "./logging.js";

const handlerLog = pinoLogger.child({ module: "billing-webhook" });

export function handleWebhook(eventId: string): void {
    handlerLog.info(
        { eventId, receivedAt: Temporal.Now.instant().toString() },
        "Webhook aceptado",
    );
}
```
