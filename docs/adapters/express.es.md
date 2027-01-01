> **Idioma:** [English](./express.md) | **Español** · [README del paquete](../../README.es.md)

# `@co-company/logger/express`

Adaptador de cero dependencias para Express (`>=4.18.0 <6.0.0`) que ofrece tres fábricas de *middleware* componibles: propagación de contexto de correlación (`AsyncLocalStorage`), registro HTTP estructurado con latencia TC39 `Temporal` y registro de errores.

```ts
import {
  createExpressContextMiddleware,
  createExpressHttpLoggerMiddleware,
  createExpressErrorLoggerMiddleware,
  type ExpressContextMiddlewareOptions,
  type ExpressErrorLoggerOptions,
  type ExpressErrorMiddleware,
  type ExpressHttpLoggerOptions,
  type ExpressMiddleware,
  type ExpressNextFunction,
  type ExpressRequestLike,
  type ExpressResponseLike,
} from '@co-company/logger/express';
```

> **Subruta alias:** También se exporta como `@co-company/logger/adapters/express`.

---

## Descripción general y cuándo usarlo

Todos los tipos de petición/respuesta en `@co-company/logger/express` son **estructurales** (`ExpressRequestLike`, `ExpressResponseLike`), por lo que este adaptador **no introduce ninguna dependencia en tiempo de ejecución sobre `express`**.

Use este adaptador cuando desee:

- Propagar un `correlationId` validado (y metadatos opcionales como `tenantId`, `userId` o `requestId`) en `AsyncLocalStorage` durante todo el ciclo de vida de cada petición Express.
- Registrar peticiones HTTP completadas o abortadas con URLs/parámetros de consulta saneados, niveles según código de estado y duraciones sub-milisegundo con TC39 `Temporal`.
- Registrar errores de aplicación de forma limpia en la tubería de 4 argumentos de Express delegando la respuesta HTTP a su propio manejador de errores.

### Orden recomendado de *middleware*

1. `createExpressContextMiddleware(...)` — **primero**, para que todos los *middlewares*, controladores y el logger HTTP hereden `correlationId` y el contexto extraído.
2. `createExpressHttpLoggerMiddleware(...)` — **al inicio**, antes de las rutas, para que la latencia abarque toda la petición.
3. Rutas y controladores de la aplicación.
4. `createExpressErrorLoggerMiddleware(...)` — **después de las rutas**, antes de su *middleware* final de renderizado JSON/HTML de errores.

### Dependencia *peer*

| Paquete | Rango de versión | Opcional |
| --- | --- | --- |
| `express` | `>=4.18.0 <6.0.0` | Sí |

---

## Referencia de API

### Tipos e interfaces estructurales

#### `ExpressRequestLike`

| Propiedad | Tipo | Requerida | Descripción |
| --- | --- | --- | --- |
| `method` | `string` | Sí | Método HTTP (p. ej., `'GET'`, `'POST'`). |
| `path` | `string` | No | Ruta de respaldo si `originalUrl` y `url` no están definidos. |
| `originalUrl` | `string` | No | URL original completa de la petición (fuente preferida para el registro). |
| `url` | `string` | No | Respaldo de URL después de `originalUrl`. |
| `ip` | `string` | No | Dirección IP del cliente (solo se registra cuando `includeIp: true`). |
| `headers` | `Readonly<Record<string, string \| string[] \| undefined>>` | Sí | Mapa de cabeceras HTTP en minúsculas. |

#### `ExpressResponseLike`

| Propiedad | Tipo | Requerida | Descripción |
| --- | --- | --- | --- |
| `statusCode` | `number` | Sí | Código de estado HTTP de la respuesta. |
| `writableEnded` | `boolean` | No | Indica si la respuesta finalizó normalmente antes del cierre del socket. Se usa internamente para detectar conexiones abortadas. |
| `setHeader` | `(name: string, value: string) => unknown` | No | Método opcional invocado para devolver la cabecera de correlación en la respuesta. |
| `on` | `(event: 'finish' \| 'close', listener: () => void) => unknown` | No | Hook opcional de eventos usado para registrar al completar o desconectarse prematuramente. |

#### Tipos de función

| Tipo | Definición |
| --- | --- |
| `ExpressNextFunction` | `(err?: unknown) => void` |
| `ExpressMiddleware` | `(req: ExpressRequestLike, res: ExpressResponseLike, next: ExpressNextFunction) => void` |
| `ExpressErrorMiddleware` | `(err: unknown, req: ExpressRequestLike, res: ExpressResponseLike, next: ExpressNextFunction) => void` |

---

### Interfaces de opciones

#### `ExpressContextMiddlewareOptions`

| Opción | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `contextStore` | `LogContextStore` | `defaultLogContext` | Almacén basado en `AsyncLocalStorage` donde se vincula el contexto mediante `store.run(context, () => next())`. |
| `correlationHeader` | `string` | `'x-correlation-id'` | Cabecera de entrada leída y cabecera de salida escrita (convertida a minúsculas internamente). |
| `validateUuid` | `boolean` | `true` | Cuando es `true`, exige formato UUID (`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`). Cuando es `false`, exige `^[A-Za-z0-9._:/-]{1,128}$`. Valores inválidos se reemplazan con `generateId()`. |
| `generateId` | `() => string` | `() => randomUUID()` | Generador invocado cuando la cabecera falta, está vacía o falla la validación. |
| `extractContext` | `(req: ExpressRequestLike) => LogContext` | `undefined` | Extractor opcional que devuelve campos adicionales combinados antes de `correlationId`. Nota: el `correlationId` del *middleware* siempre sobrescribe cualquier `correlationId` devuelto por `extractContext`. |

#### `ExpressHttpLoggerOptions`

| Opción | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `logger` | `Logger \| undefined` | `defaultLogger` (`@co-company/logger`) | Instancia de logger destino. Usa automáticamente el logger global del paquete cuando se omite. |
| `skip` | `(req: ExpressRequestLike, res: ExpressResponseLike) => boolean` | `undefined` | Predicado evaluado al finalizar/cerrar la respuesta; devuelva `true` para omitir el registro (p. ej., `/health`). |
| `customLogLevel` | `(req: ExpressRequestLike, res: ExpressResponseLike) => LogLevel` | `status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info'` | Función personalizada para seleccionar el nivel de log según la petición/respuesta. |
| `includeIp` | `boolean` | `false` | Cuando es `true` y `req.ip` tiene valor, añade `ip` al payload de metadatos. |
| `includeUserAgent` | `boolean` | `false` | Cuando es `true` y existe la cabecera `user-agent`, añade `userAgent` al payload. |
| `sanitizeQuery` | `boolean` | `true` | Cuando es `true`, sanea credenciales en URLs y parámetros de consulta sensibles mediante el redactor del logger. Cuando es `false`, registra `rawPath` tal cual. |

#### `ExpressErrorLoggerOptions`

| Opción | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `logger` | `Logger \| undefined` | `defaultLogger` (`@co-company/logger`) | Instancia de logger destino. |
| `isOperationalError` | `(err: unknown) => boolean` | `undefined` (por defecto `false`) | Clasifica los errores: si devuelve `true`, registra con nivel `'warn'`, mensaje `'Handled application error'` y `{ method, path, error: err }`; si es `false`, registra con nivel `'error'`, mensaje `'Unhandled error in HTTP request'` y `{ method, path, err }`. |

---

### Fábricas de *middleware*

| Función | Parámetros y valores por defecto | Retorno | Errores lanzados | Comportamiento y payload registrado |
| --- | --- | --- | --- | --- |
| `createExpressContextMiddleware(options?: ExpressContextMiddlewareOptions)` | `options = {}` | `ExpressMiddleware` | Ninguno (propaga excepciones de `extractContext` / `next`) | Lee el primer valor recortado no vacío de `correlationHeader` (soporta `string` y `string[]`), lo sanea, establece la cabecera de respuesta con `res.setHeader?.(headerName, correlationId)`, combina `extractContext(req)` + `{ correlationId }` y ejecuta `next()` dentro de `store.run(...)`. |
| `createExpressHttpLoggerMiddleware(options?: ExpressHttpLoggerOptions)` | `options = {}` | `ExpressMiddleware` | Ninguno | Captura `Temporal.Now.instant()` al entrar y adjunta un listener deduplicado de `finish`/`close`. Al finalizar (o abortarse), evalúa `skip`, calcula `durationMs = elapsedMsSince(startedAt)`, resuelve `rawPath = req.originalUrl ?? req.url ?? req.path ?? '/'`, sanea la URL si `sanitizeQuery` es `true` y registra `` `${req.method} ${safePath}` `` con `{ method, path, statusCode, durationMs, ...(ip?), ...(userAgent?) }`. |
| `createExpressErrorLoggerMiddleware(options?: ExpressErrorLoggerOptions)` | `options = {}` | `ExpressErrorMiddleware` | Ninguno | Resuelve `rawPath = req.originalUrl ?? req.url ?? req.path ?? '/'`, siempre lo sanea (`sanitizeQuery = true`), registra errores operacionales en `'warn'` (`{ method, path, error: err }`) o inesperados en `'error'` (`{ method, path, err }`) y luego invoca `next(err)`. |

> **Diferencia en la clave del error en `createExpressErrorLoggerMiddleware`:** Los errores operacionales se almacenan bajo la clave `error`, mientras que los errores no controlados se almacenan bajo `err`.

---

### Comportamiento interno compartido (`src/adapters/shared.ts`)

El adaptador usa tres utilidades internas (no re-exportadas directamente):

- **Saneamiento del ID de correlación:** Recorta espacios y descarta valores vacíos. Con `validateUuid: true` exige formato UUID (`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`). Con `validateUuid: false` exige `^[A-Za-z0-9._:/-]{1,128}$` para evitar inyección en cabeceras o logs.
- **Resolución del redactor:** Reutiliza el redactor interno adjunto al logger (`INTERNAL_REDACTOR`) si existe, de modo que las claves/patrones personalizados también protejan las URLs de petición. Si no existe, usa `createRedactor({ redactUrls: true })`. Cuando `sanitizeQuery: false`, usa `createRedactor({ redactUrls: false })`.
- **Listener de disparo único `finish`/`close`:** Si `typeof res.on === 'function'`, registra listeners para `'finish'` y `'close'`. Una bandera booleana garantiza que el callback se ejecute como máximo una vez. En `'close'`, solo se invoca si `res.writableEnded !== true` (capturando desconexiones abortadas sin duplicar logs en respuestas normales).

---

## Ejemplos de uso

### 1. Inicio rápido — Aplicación Express estándar

```ts
import express from 'express';
import { configureLogger } from '@co-company/logger';
import {
  createExpressContextMiddleware,
  createExpressHttpLoggerMiddleware,
  createExpressErrorLoggerMiddleware,
} from '@co-company/logger/express';

configureLogger({
  project: 'orders-platform',
  service: 'orders-api',
  environment: 'production',
  level: 'info',
  format: 'json',
});

const app = express();

app.use(createExpressContextMiddleware());
app.use(createExpressHttpLoggerMiddleware());

app.get('/api/orders/:orderId', (req, res) => {
  res.json({ orderId: req.params.orderId, checkedAt: Temporal.Now.instant().toString() });
});

app.use(createExpressErrorLoggerMiddleware());
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  void err;
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(3000);
```

### 2. Cabecera personalizada, IDs no UUID y contexto adicional

```ts
import { LogContextStore } from '@co-company/logger/context';
import { createExpressContextMiddleware } from '@co-company/logger/express';

const requestContext = new LogContextStore();

export const correlationMiddleware = createExpressContextMiddleware({
  contextStore: requestContext,
  correlationHeader: 'x-request-id',
  // Acepta IDs de traza como "edge-us1/req-8841"
  validateUuid: false,
  generateId: () => `req-${Temporal.Now.instant().epochNanoseconds.toString(36)}`,
  extractContext: (req) => {
    const tenantHeader = req.headers['x-tenant-id'];
    const tenantId = typeof tenantHeader === 'string' ? tenantHeader : undefined;
    return tenantId ? { tenantId } : {};
  },
});
```

### 3. Filtrado de *health checks*, niveles personalizados y metadatos de petición

```ts
import { createLogger } from '@co-company/logger';
import { createExpressHttpLoggerMiddleware } from '@co-company/logger/express';

const httpLogger = createLogger({
  service: 'gateway-api',
  module: 'http',
  level: 'info',
  format: 'json',
  redaction: {
    keys: ['sessionCode'],
  },
});

export const accessLogMiddleware = createExpressHttpLoggerMiddleware({
  logger: httpLogger,
  includeIp: true,
  includeUserAgent: true,
  sanitizeQuery: true,
  skip: (req, res) => req.path === '/healthz' && res.statusCode === 200,
  customLogLevel: (_req, res) => {
    if (res.statusCode >= 500) return 'error';
    if (res.statusCode === 404) return 'info';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
});
```

### 4. Clasificación entre errores operacionales e inesperados

```ts
import type { ErrorRequestHandler } from 'express';
import { createExpressErrorLoggerMiddleware } from '@co-company/logger/express';

class AppError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly operational = true,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const errorLoggerMiddleware = createExpressErrorLoggerMiddleware({
  isOperationalError: (err) => err instanceof AppError && err.operational,
});

export const errorResponder: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: 'Unexpected server error' });
};
```

---

## Ver también

- [README del paquete](../../README.es.md)
- [Arquitectura](../ARCHITECTURE.es.md)
- [`@co-company/logger/nestjs`](./nestjs.es.md)
- [`@co-company/logger/fastify`](./fastify.es.md)
