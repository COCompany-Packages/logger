# `src/context/` — Propagación automática de contexto con `AsyncLocalStorage`

Esta carpeta implementa el submódulo `@co-company/logger/context` (`index.ts` y `store.ts`), encargado de propagar automáticamente metadatos de trazabilidad (`correlationId`, `requestId`, `traceId`, `spanId`, `tenantId`, `userId`, `sessionId` y claves personalizadas) a través de operaciones asíncronas en Node.js sin tener que pasar el logger o los IDs como parámetro por cada capa de la aplicación.

---

## 1. `index.ts` — Re-exportaciones del submódulo

Re-exporta toda la API pública de `store.ts`:
- `LogContextStore`
- `defaultLogContext`
- `runWithLogContext`
- `getLogContext`
- `updateLogContext`

---

## 2. `LogContextStore` (`store.ts`)

Clase respaldada por `node:async_hooks` (`AsyncLocalStorage<Record<string, unknown>>`) que implementa la interfaz `ContextStoreReader`. Permite ejecutar bloques síncronos o asíncronos dentro de un ámbito de contexto aislado que hereda y combina los campos de cualquier contexto padre activo.

### Constructor

```ts
new LogContextStore()
```

No recibe parámetros; inicializa su propia instancia privada de `AsyncLocalStorage`.

### Métodos de `LogContextStore`

#### `run<T>(context, callback)`

Ejecuta `callback` dentro de un nuevo ámbito asíncrono combinando el contexto padre activo (si existe) con `context` (las claves nuevas sobrescriben a las del padre sin mutar el contexto exterior).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `context` | `LogContext` | *(requerido)* | Campos contextuales a vincular durante la ejecución de `callback`. |
| `callback` | `() => T` | *(requerido)* | Función síncrona o `async` que se ejecutará con este contexto activo. |

**Retorno:** `T` (el valor o `Promise` devuelto por `callback`).

#### `get()`

Devuelve una copia superficial del contexto activo actual o `undefined` si se invoca fuera de un bloque `run(...)`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| *(sin parámetros)* | — | — | Lee el contexto activo del ámbito actual de forma segura (sin exponer la referencia interna). |

**Retorno:** `LogContext | undefined`.

#### `set(patch)`

Actualiza **en sitio** el contexto activo más cercano (por ejemplo, para añadir `userId` o `tenantId` después de que se ejecute un middleware de autenticación). Ignora propiedades cuyo valor sea `undefined`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `patch` | `LogContext` | *(requerido)* | Campos parciales a fusionar en el contexto activo actual. |

**Retorno:** `boolean` (`true` si existía un ámbito activo y se aplicó el cambio; `false` si no había ningún contexto activo).

---

## 3. Instancia y funciones de conveniencia (`store.ts`)

### `defaultLogContext`

Instancia compartida de `LogContextStore` (`new LogContextStore()`). Es el almacén de contexto que `createLogger()` y los adaptadores HTTP (Express, NestJS, Fastify, Koa, Hono) usan por defecto cuando no se especifica un `contextStore` personalizado.

### `runWithLogContext<T>(context, callback)`

Atajo que delega directamente en `defaultLogContext.run(context, callback)`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `context` | `LogContext` | *(requerido)* | Metadatos contextuales a propagar en `defaultLogContext`. |
| `callback` | `() => T` | *(requerido)* | Bloque de código que se ejecutará con ese contexto activo. |

**Retorno:** `T`.

### `getLogContext()`

Atajo que delega en `defaultLogContext.get()`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| *(sin parámetros)* | — | — | Obtiene una copia del contexto activo en `defaultLogContext`. |

**Retorno:** `LogContext | undefined`.

### `updateLogContext(patch)`

Atajo que delega en `defaultLogContext.set(patch)`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `patch` | `LogContext` | *(requerido)* | Campos a agregar o sobrescribir en el contexto activo de `defaultLogContext`. |

**Retorno:** `boolean`.

---

## 4. Ejemplo práctico completo

```ts
import { createLogger } from "@co-company/logger";
import {
    LogContextStore,
    defaultLogContext,
    runWithLogContext,
    getLogContext,
    updateLogContext,
} from "@co-company/logger/context";

// --- A. Uso del almacén global por defecto (defaultLogContext) ---
const logger = createLogger({
    service: "orders-service", // Servicio emisor
    format: "json", // Formato estructurado
    contextStore: defaultLogContext, // Explícito (también es el valor por defecto en Node.js)
});

async function processOrder(orderId: string): Promise<void> {
    // Enriquece el contexto activo tras resolver el usuario autenticado
    const updated = updateLogContext({
        userId: "usr-402", // Se promueve a campo de primer nivel en LogRecord
        tenantId: "co-latam", // Se promueve a campo de primer nivel en LogRecord
    });

    const snapshot = getLogContext(); // Copia inmutable del contexto actual
    logger.info("Procesando orden", {
        orderId,
        contextUpdated: updated,
        activeCorrelationId: snapshot?.correlationId,
        startedAt: Temporal.Now.instant().toString(),
    });
}

await runWithLogContext(
    {
        correlationId: "corr-9b1deb4d", // Propagado a toda la cadena async
        requestId: "req-7781", // Identificador de petición
        traceId: "4bf92f3577b34da6a3ce929d0e0e4736", // Traza distribuida
    },
    async () => {
        await processOrder("ORD-5501");

        // Contexto anidado: hereda correlationId/userId/tenantId y añade spanId solo aquí
        await runWithLogContext({ spanId: "00f067aa0ba902b7" }, async () => {
            logger.info("Pago autorizado en pasarela");
        });
    },
);

// --- B. Uso de un LogContextStore aislado para un worker independiente ---
const workerStore = new LogContextStore();
const workerLogger = createLogger({
    service: "email-worker", // Servicio del worker
    contextStore: workerStore, // Aislado del defaultLogContext HTTP
});

workerStore.run({ correlationId: "job-881", queue: "transactional-emails" }, () => {
    workerLogger.info("Correo despachado correctamente");
});
```
