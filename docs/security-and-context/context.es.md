> **Idioma:** [English](./context.md) | **Español** · [README del paquete](../../README.es.md)

# Almacén de Contexto de Ejecución

```ts
import {
    defaultLogContext,
    getLogContext,
    LogContextStore,
    runWithLogContext,
    updateLogContext,
} from "@co-company/logger/context";
```

## Descripción general

El subpaquete `@co-company/logger/context` provee un almacén de contexto de ejecución basado en `AsyncLocalStorage` (mediante `node:async_hooks`) para propagar automáticamente campos de correlación, trazabilidad, tenant, usuario y metadatos personalizados a través de fronteras asíncronas como peticiones HTTP, workers en segundo plano, consumidores de colas y manejadores de eventos.

Úsalo cuando necesites:

- Propagar automáticamente `correlationId`, `requestId`, `traceId`, `spanId`, `tenantId`, `userId`, `sessionId` y campos personalizados sin pasar manualmente el logger o el contexto por cada función.
- Aislar ámbitos anidados (por ejemplo, un lote de cola que ejecuta subcontextos independientes por mensaje sobrescribiendo solo `requestId` o `tenantId`).
- Enriquecer de forma segura y en sitio el contexto activo cuando un middleware de autenticación resuelve `userId` o `tenantId` durante la petición.

> **Nota de runtime:** Debido a que `LogContextStore` importa `AsyncLocalStorage` desde `node:async_hooks`, este subpaquete está pensado para entornos **Node.js** (y SSR ejecutado en Node.js). Para navegadores o Web Workers, usa [`@co-company/logger/browser`](./browser.es.md) y pasa un `ContextStoreReader` personalizado si lo necesitas (o desactívalo con `contextStore: false`).

---

## Referencia de API

### Símbolos exportados

| Símbolo | Tipo | Resumen |
| --- | --- | --- |
| `LogContextStore` | `class` | Implementación de `ContextStoreReader` respaldada por `AsyncLocalStorage`. |
| `defaultLogContext` | `const` | Instancia singleton compartida de `LogContextStore` (`new LogContextStore()`). |
| `runWithLogContext` | `function` | Envoltorio de conveniencia para `defaultLogContext.run(context, callback)`. |
| `getLogContext` | `function` | Envoltorio de conveniencia para `defaultLogContext.get()`. |
| `updateLogContext` | `function` | Envoltorio de conveniencia para `defaultLogContext.set(patch)`. |

> **Tipos relacionados:** `LogContext` y `ContextStoreReader` se definen en los tipos centrales del paquete (`@co-company/logger`) y se documentan aquí como referencia.

### Clase: `LogContextStore`

Implementa `ContextStoreReader`. Mantiene internamente una instancia privada `new AsyncLocalStorage<Record<string, unknown>>()`.

#### Constructor

```ts
new LogContextStore()
```

No recibe parámetros. Crea una instancia dedicada cuando necesites espacios de nombres completamente aislados (por ejemplo, en pruebas unitarias o workers independientes).

#### Métodos

| Método | Firma | Retorno | Descripción |
| --- | --- | --- | --- |
| `run` | `run<T>(context: LogContext, callback: () => T): T` | `T` | Ejecuta `callback` dentro de un nuevo contexto asíncrono combinando el contexto padre activo (si existe) con `context` (`{ ...parent, ...context }`). Las claves de `context` prevalecen sobre las del padre. Devuelve lo que retorne `callback` (incluidas Promesas). |
| `get` | `get(): LogContext \| undefined` | `LogContext \| undefined` | Devuelve una copia superficial (`{ ...store } as LogContext`) del contexto activo, o `undefined` si se llama fuera de un ámbito `run(...)`. |
| `set` | `set(patch: LogContext): boolean` | `boolean` | Muta **en sitio** el almacén del contexto activo para cada entrada en `patch` cuyo valor sea `!== undefined`. Devuelve `true` si existe un contexto activo o `false` si se llama fuera de `run(...)`. |

**Errores lanzados:** Ningún método de `LogContextStore` lanza errores por sí mismo. Cualquier excepción o rechazo producido dentro de `callback` en `run(...)` se propaga sin modificaciones.

### Singleton y funciones auxiliares

| Exportación | Firma | Delega en |
| --- | --- | --- |
| `defaultLogContext` | `const defaultLogContext: LogContextStore` | Instancia singleton compartida (`new LogContextStore()`). |
| `runWithLogContext` | `function runWithLogContext<T>(context: LogContext, callback: () => T): T` | `defaultLogContext.run(context, callback)` |
| `getLogContext` | `function getLogContext(): LogContext \| undefined` | `defaultLogContext.get()` |
| `updateLogContext` | `function updateLogContext(patch: LogContext): boolean` | `defaultLogContext.set(patch)` |

### Tipos relacionados (`@co-company/logger`)

#### `LogContext`

| Propiedad | Tipo | Descripción |
| --- | --- | --- |
| `correlationId` | `string \| undefined` | Identificador de correlación de extremo a extremo (promovido a `LogRecord.correlationId`). |
| `requestId` | `string \| undefined` | Identificador por petición (promovido a `LogRecord.requestId`). |
| `traceId` | `string \| undefined` | Identificador de traza distribuida (promovido a `LogRecord.traceId`). |
| `spanId` | `string \| undefined` | Identificador de span distribuido (promovido a `LogRecord.spanId`). |
| `tenantId` | `string \| undefined` | Identificador de inquilino / tenant (promovido a `LogRecord.tenantId`). |
| `userId` | `string \| undefined` | Identificador de usuario autenticado (promovido a `LogRecord.userId`). |
| `sessionId` | `string \| undefined` | Identificador de sesión (conservado dentro de `LogRecord.context`). |
| `[key: string]` | `unknown` | Cualquier campo personalizado adicional (combinado en `LogRecord.context`). |

#### `ContextStoreReader`

| Miembro | Firma | Descripción |
| --- | --- | --- |
| `get` | `get(): LogContext \| undefined` | Contrato mínimo de lectura requerido por `LoggerConfig.contextStore`. |

---

## Detalles de comportamiento

- **Precedencia de mezcla en `CoLogger`:** Al emitir un registro, los campos se combinan en el orden `{ ...bindings, ...ambientContext, ...meta }`. Los metadatos explícitos de la llamada sobrescriben el contexto ambiental, y este sobrescribe los `bindings` del logger padre/hijo.
- **Copia superficial al leer:** `get()` devuelve una copia superficial (`{ ...store }`). Modificar el objeto devuelto no afecta el almacén activo; utiliza `set(...)` o `updateLogContext(...)`.
- **Valores `undefined` ignorados:** `set(patch)` solo escribe propiedades con `value !== undefined`. No es posible borrar una clave existente pasando `{ userId: undefined }`.
- **Aislamiento en ámbitos anidados:** Como `run(...)` crea un nuevo objeto combinado (`{ ...parent, ...context }`), llamar a `updateLogContext(...)` dentro de un `run(...)` anidado solo muta el ámbito interno sin alterar el contexto padre.
- **Seguridad en fronteras asíncronas:** Al devolver una `Promise` desde `run(..., async () => { ... })`, el contexto permanece activo tras `await`, temporizadores y operaciones de E/S de esa cadena asíncrona.

---

## Ejemplos

### Inicio rápido con `runWithLogContext` y `updateLogContext`

```ts
import {
    getLogContext,
    runWithLogContext,
    updateLogContext,
} from "@co-company/logger/context";

async function authenticateAndProcess(): Promise<void> {
    const requestStartedAt = Temporal.Now.instant().toString();

    await runWithLogContext(
        {
            correlationId: "corr-7f9a21",
            requestId: "req-1042",
            startedAt: requestStartedAt,
        },
        async () => {
            // Simulación de búsqueda de autenticación asíncrona
            await Promise.resolve();

            // Enriquece el ámbito activo en sitio tras autenticar
            const updated = updateLogContext({
                tenantId: "tenant-acme",
                userId: "user-88",
                // Ignorado porque su valor es undefined
                requestId: undefined,
            });

            const current = getLogContext();
            // updated === true
            // current === {
            //   correlationId: "corr-7f9a21",
            //   requestId: "req-1042",
            //   startedAt: "2026-12-31T18:14:07Z",
            //   tenantId: "tenant-acme",
            //   userId: "user-88",
            // }
            console.log({ updated, current });
        },
    );

    // Fuera de run(), getLogContext() devuelve undefined y updateLogContext() devuelve false
    console.log(getLogContext()); // undefined
    console.log(updateLogContext({ userId: "late" })); // false
}

void authenticateAndProcess();
```

### Ámbitos anidados para procesamiento por lotes / colas

```ts
import { getLogContext, runWithLogContext, updateLogContext } from "@co-company/logger/context";

interface QueueMessage {
    readonly id: string;
    readonly tenantId: string;
    readonly payloadDate: Temporal.PlainDate;
}

async function processBatch(batchId: string, messages: readonly QueueMessage[]): Promise<void> {
    await runWithLogContext({ correlationId: batchId, jobType: "billing-sync" }, async () => {
        for (const msg of messages) {
            // Cada mensaje obtiene su propia copia superficial que hereda correlationId y jobType
            await runWithLogContext(
                {
                    requestId: msg.id,
                    tenantId: msg.tenantId,
                    billingDate: msg.payloadDate.toString(),
                },
                async () => {
                    updateLogContext({ attempt: 1 });
                    await Promise.resolve();
                    console.log("Ámbito interno:", getLogContext());
                },
            );
        }

        // El ámbito externo del lote no se ve afectado por los cambios internos
        console.log("Ámbito externo:", getLogContext());
        // { correlationId: batchId, jobType: "billing-sync" }
    });
}

void processBatch("batch-2026-12", [
    { id: "msg-1", tenantId: "t-alpha", payloadDate: Temporal.PlainDate.from("2026-12-31") },
    { id: "msg-2", tenantId: "t-beta", payloadDate: Temporal.PlainDate.from("2026-12-31") },
]);
```

### Instancia aislada de `LogContextStore` y uso entre archivos

```ts
// telemetry/context.ts
import { LogContextStore } from "@co-company/logger/context";

export const workerContext = new LogContextStore();
```

```ts
// worker.ts
import { createBrowserLogger } from "@co-company/logger/browser";
import { workerContext } from "./telemetry/context.js";

// Cualquier LoggerConfig acepta un ContextStoreReader (como defaultLogContext o una instancia propia)
const workerLogger = createBrowserLogger({
    service: "invoice-worker",
    environment: "production",
    contextStore: workerContext,
});

export async function runInvoiceJob(jobId: string): Promise<void> {
    const triggeredAt = Temporal.Now.zonedDateTimeISO("UTC").toString();

    await workerContext.run(
        { correlationId: jobId, triggeredAt, stage: "pdf-render" },
        async () => {
            workerLogger.info("Iniciando generación de factura");
            workerContext.set({ stage: "email-dispatch" });
            workerLogger.info("Enviando factura por correo");
        },
    );
}
```

### Manejo de errores dentro de `runWithLogContext`

```ts
import { defaultLogContext } from "@co-company/logger/context";

async function executeWithErrorSafety(): Promise<void> {
    try {
        await defaultLogContext.run(
            { requestId: "req-err-9", recordedAt: Temporal.Now.instant().toString() },
            async () => {
                // El contexto sigue activo durante el trabajo asíncrono
                const snapshot = defaultLogContext.get();
                throw new Error(`Timeout de pasarela de pago para ${String(snapshot?.requestId)}`);
            },
        );
    } catch (error) {
        // El error original se propaga normalmente y el contexto no se filtra al salir
        console.error("Capturado:", error);
        console.log("Contexto activo tras catch:", defaultLogContext.get()); // undefined
    }
}

void executeWithErrorSafety();
```

---

## Véase también

- [Seguridad y redacción](./security.es.md) — Limpieza de secretos y sanitización de caracteres de control.
- [Logger para navegador](./browser.es.md) — Punto de entrada sin dependencias de Node.js (nota: pasa `contextStore` explícitamente o desactívalo con `contextStore: false`).
