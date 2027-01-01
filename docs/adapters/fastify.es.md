> **Idioma:** [English](./fastify.md) | **Español** · [README del paquete](../../README.es.md)

# `@co-company/logger/fastify`

Adaptador de cero dependencias para Fastify (`>=4.0.0 <6.0.0`) que registra los hooks del ciclo de vida `onRequest`, `onResponse` y `onError` para propagación de ID de correlación (`AsyncLocalStorage`), medición de latencia TC39 `Temporal`, saneamiento de URLs y registro estructurado de errores.

```ts
import {
  registerFastifyLoggerHooks,
  type FastifyInstanceLike,
  type FastifyLoggerPluginOptions,
  type FastifyReplyLike,
  type FastifyRequestLike,
} from '@co-company/logger/fastify';
```

> **Subruta alias:** También se exporta como `@co-company/logger/adapters/fastify`.

---

## Descripción general y cuándo usarlo

Todas las interfaces de Fastify en `@co-company/logger/fastify` son **estructurales** (`FastifyInstanceLike`, `FastifyRequestLike`, `FastifyReplyLike`), por lo que este adaptador requiere **cero dependencias en tiempo de ejecución sobre `fastify`**.

Use este adaptador cuando desee:

- Adjuntar registro estructurado de peticiones, respuestas y errores de `@co-company/logger` directamente a una instancia de Fastify sin depender de la encapsulación de plugins de Fastify.
- Propagar automáticamente IDs de correlación desde las cabeceras entrantes, con respaldo en `request.id` y finalmente `randomUUID()`.
- Medir duraciones exactas con un `WeakMap<FastifyRequestLike, Temporal.Instant>` (sin mutar el objeto `request`).
- Redactar automáticamente credenciales y parámetros sensibles en las URLs registradas usando el redactor de su logger.

### Dependencia *peer*

| Paquete | Rango de versión | Opcional |
| --- | --- | --- |
| `fastify` | `>=4.0.0 <6.0.0` | Sí |

---

## Referencia de API

### Interfaces estructurales

#### `FastifyRequestLike`

| Propiedad | Tipo | Requerida | Descripción |
| --- | --- | --- | --- |
| `id` | `string` | No | ID generado por Fastify usado como respaldo si la cabecera falta o es inválida. |
| `method` | `string` | Sí | Método HTTP (p. ej., `'GET'`, `'POST'`). |
| `url` | `string` | Sí | URL completa de la petición (siempre saneada antes de registrar). |
| `ip` | `string` | No | Dirección IP del cliente (presente en la forma estructural; no se registra automáticamente en `registerFastifyLoggerHooks`). |
| `headers` | `Readonly<Record<string, string \| string[] \| undefined>>` | Sí | Mapa de cabeceras HTTP en minúsculas. |

#### `FastifyReplyLike`

| Propiedad | Tipo | Requerida | Descripción |
| --- | --- | --- | --- |
| `statusCode` | `number` | Sí | Código de estado HTTP de la respuesta. |
| `header` | `(name: string, value: string) => unknown` | Sí | Método invocado para escribir la cabecera de correlación en la respuesta. |

#### `FastifyInstanceLike`

Interfaz sobrecargada compatible con las firmas de `addHook(...)` de Fastify:

```ts
export interface FastifyInstanceLike {
  addHook(
    name: 'onRequest',
    hook: (request: FastifyRequestLike, reply: FastifyReplyLike, done: (err?: Error) => void) => void,
  ): unknown;
  addHook(
    name: 'onResponse',
    hook: (request: FastifyRequestLike, reply: FastifyReplyLike, done: (err?: Error) => void) => void,
  ): unknown;
  addHook(
    name: 'onError',
    hook: (
      request: FastifyRequestLike,
      reply: FastifyReplyLike,
      error: Error,
      done: () => void,
    ) => void,
  ): unknown;
}
```

---

### Interfaz de opciones

#### `FastifyLoggerPluginOptions`

| Opción | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `logger` | `Logger \| undefined` | `defaultLogger` (`@co-company/logger`) | Instancia de logger destino. Usa automáticamente el logger global del paquete cuando se omite. |
| `contextStore` | `LogContextStore` | `defaultLogContext` | Almacén `AsyncLocalStorage` donde se vincula `{ correlationId }` con `store.run(context, () => done())`. |
| `correlationHeader` | `string` | `'x-correlation-id'` | Nombre de la cabecera de entrada/salida (convertido a minúsculas internamente). |
| `validateUuid` | `boolean` | `false` | Cuando es `true`, exige formato UUID (`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`). Cuando es `false`, acepta IDs seguros `^[A-Za-z0-9._:/-]{1,128}$`. |
| `skip` | `(request: FastifyRequestLike) => boolean` | `undefined` | Predicado evaluado en `onResponse`; devuelva `true` para omitir el registro de acceso de esa petición. Nota: `onError` **no** se omite mediante `skip`. |

---

### Funciones

| Firma | Parámetros y valores por defecto | Retorno | Errores lanzados | Descripción |
| --- | --- | --- | --- | --- |
| `registerFastifyLoggerHooks(fastify: FastifyInstanceLike, options?: FastifyLoggerPluginOptions): void` | `options = {}` | `void` | Ninguno | Registra los hooks `onRequest`, `onResponse` y `onError` en `fastify`. |

#### Comportamiento por hook

| Hook | Comportamiento | Mensaje y metadatos registrados |
| --- | --- | --- |
| `onRequest` | Resuelve `correlationId` en orden de prioridad: (1) `request.headers[headerName]` saneado (admite `string` y `string[]`), (2) `request.id` saneado, (3) `randomUUID()`. Establece `reply.header(headerName, correlationId)`. Guarda `Temporal.Now.instant()` en un `WeakMap` interno. Llama a `store.run({ correlationId }, () => done())`. | Ninguno |
| `onResponse` | Si `options.skip?.(request)` devuelve `true`, llama a `done()` de inmediato. De lo contrario recupera `startedAt` del `WeakMap` (con respaldo `Temporal.Now.instant()`), calcula `durationMs = elapsedMsSince(startedAt)`, sanea `request.url` con el redactor del logger, selecciona nivel (`error` para `>=500`, `warn` para `>=400`, `info` en el resto), registra y llama a `done()`. | Mensaje: `` `${request.method} ${path}` ``<br>Meta: `{ method, path, statusCode, durationMs }` |
| `onError` | Sanea `request.url` con el redactor del logger, registra en `'error'` y llama a `done()`. | Mensaje: `` `Unhandled Fastify error in ${request.method} ${path}` ``<br>Meta: `{ method, path, err: error }` |

---

### Comportamiento interno compartido (`src/adapters/shared.ts`)

- **Saneamiento del ID de correlación:** Recorta espacios y descarta valores vacíos. Con `validateUuid: true` exige formato UUID (`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`). Con `validateUuid: false` exige `^[A-Za-z0-9._:/-]{1,128}$`.
- **Redacción de URLs:** Siempre habilitada (`resolveAdapterRedactor(targetLogger, true)`). Reutiliza el redactor interno adjunto al logger (`INTERNAL_REDACTOR`) si existe, de modo que sus claves/patrones personalizados también protejan los parámetros *query*; en caso contrario crea un redactor por defecto con `{ redactUrls: true }`.
- **Sin listener `finish`/`close`:** A diferencia de los middlewares de Express y NestJS, Fastify invoca `onResponse` de forma nativa cuando la respuesta concluye, por lo que `registerFastifyLoggerHooks` no adjunta listeners directos al socket.

---

## Ejemplos de uso

### 1. Inicio rápido — Configuración de servidor Fastify

```ts
import Fastify from 'fastify';
import { configureLogger } from '@co-company/logger';
import { registerFastifyLoggerHooks } from '@co-company/logger/fastify';

configureLogger({
  project: 'payments-platform',
  service: 'ledger-api',
  environment: 'production',
  level: 'info',
  format: 'json',
});

const fastify = Fastify({ logger: false });

registerFastifyLoggerHooks(fastify);

fastify.get('/api/health', async () => ({
  status: 'ok',
  checkedAt: Temporal.Now.instant().toString(),
}));

await fastify.listen({ port: 3000, host: '0.0.0.0' });
```

### 2. Logger personalizado, cabecera de correlación y exclusión de rutas de salud

```ts
import Fastify from 'fastify';
import { createLogger } from '@co-company/logger';
import { LogContextStore } from '@co-company/logger/context';
import { registerFastifyLoggerHooks } from '@co-company/logger/fastify';

const fastify = Fastify({ logger: false });
const contextStore = new LogContextStore();

const httpLogger = createLogger({
  service: 'billing-gateway',
  module: 'fastify-http',
  level: 'info',
  format: 'json',
  contextStore,
  redaction: {
    keys: ['apiToken', 'clientSecret'],
  },
});

registerFastifyLoggerHooks(fastify, {
  logger: httpLogger,
  contextStore,
  correlationHeader: 'x-request-id',
  validateUuid: true,
  skip: (request) => request.url === '/healthz' || request.url.startsWith('/metrics'),
});
```

### 3. Manejo estructurado de errores y lectura de contexto en rutas

```ts
import Fastify from 'fastify';
import { getLogContext } from '@co-company/logger/context';
import { logger } from '@co-company/logger';
import { registerFastifyLoggerHooks } from '@co-company/logger/fastify';

const fastify = Fastify({ logger: false });

registerFastifyLoggerHooks(fastify);

fastify.setErrorHandler((error, _request, reply) => {
  // El hook onError ya registró el error estructurado con la ruta saneada
  const ctx = getLogContext();
  reply.status(500).send({
    error: 'Internal server error',
    correlationId: ctx?.correlationId,
    message: error.message,
  });
});

fastify.get('/api/invoices/:id', async (request) => {
  const { id } = request.params as { id: string };
  logger.info('Cargando factura', { invoiceId: id });
  return { invoiceId: id, retrievedAt: Temporal.Now.instant().toString() };
});
```

### 4. Pruebas unitarias con un *stub* estructural de Fastify

Dado que `registerFastifyLoggerHooks` solo depende de `FastifyInstanceLike`, puede probar los hooks sin levantar un servidor HTTP real.

```ts
import { describe, expect, it } from 'vitest';
import { MemoryTransport, createLogger } from '@co-company/logger';
import {
  registerFastifyLoggerHooks,
  type FastifyInstanceLike,
  type FastifyReplyLike,
  type FastifyRequestLike,
} from '@co-company/logger/fastify';

describe('registerFastifyLoggerHooks', () => {
  it('propaga correlationId y registra la URL saneada en onResponse', () => {
    const memory = new MemoryTransport();
    const testLogger = createLogger({
      service: 'fastify-spec',
      environment: 'test',
      level: 'info',
      transports: [memory],
    });

    const hooks = new Map<string, (...args: unknown[]) => void>();
    const fakeFastify: FastifyInstanceLike = {
      addHook(name: string, hook: (...args: unknown[]) => void) {
        hooks.set(name, hook);
      },
    };

    registerFastifyLoggerHooks(fakeFastify, { logger: testLogger });

    const req: FastifyRequestLike = {
      id: 'req-42',
      method: 'GET',
      url: '/api/stream?token=super-secret&page=1',
      headers: { 'x-correlation-id': 'trace-abc-123' },
    };
    const headers = new Map<string, string>();
    const reply: FastifyReplyLike = {
      statusCode: 200,
      header(name, value) {
        headers.set(name, value);
      },
    };

    hooks.get('onRequest')?.(req, reply, () => {
      hooks.get('onResponse')?.(req, reply, () => undefined);
    });

    expect(headers.get('x-correlation-id')).toBe('trace-abc-123');
    expect(memory.records).toHaveLength(1);
    expect(memory.records[0]?.context?.path).toBe('/api/stream?token=[REDACTED]&page=1');
  });
});
```

---

## Ver también

- [README del paquete](../../README.es.md)
- [Arquitectura](../ARCHITECTURE.es.md)
- [`@co-company/logger/express`](./express.es.md)
- [`@co-company/logger/nestjs`](./nestjs.es.md)
