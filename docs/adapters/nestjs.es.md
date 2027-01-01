> **Idioma:** [English](./nestjs.md) | **Español** · [README del paquete](../../README.es.md)

# `@co-company/logger/nestjs`

Adaptador de cero dependencias para NestJS (`>=10.0.0 <12.0.0`) que ofrece una clase compatible con `LoggerService` (`NestLoggerAdapter`), un token de DI (`CO_LOGGER_TOKEN`), una fábrica de *middleware* para correlación y registro HTTP (`createNestLoggerMiddleware`) y un auxiliar para filtros de excepciones (`logNestException`).

```ts
import {
  CO_LOGGER_TOKEN,
  NestLoggerAdapter,
  createNestLogger,
  createNestLoggerMiddleware,
  logNestException,
  type NestCallHandlerLike,
  type NestExecutionContextLike,
  type NestHttpRequestLike,
  type NestHttpResponseLike,
  type NestLogLevel,
  type NestLoggerServiceLike,
  type NestMiddlewareOptions,
  type NestObservableLike,
} from '@co-company/logger/nestjs';
```

> **Subruta alias:** También se exporta como `@co-company/logger/adapters/nestjs`.

---

## Descripción general y cuándo usarlo

Todos los contratos de NestJS en `@co-company/logger/nestjs` son **estructurales** (`NestLoggerServiceLike`, `NestHttpRequestLike`, `NestHttpResponseLike`, `NestExecutionContextLike`, `NestObservableLike`, `NestCallHandlerLike`), por lo que este adaptador **no introduce ninguna dependencia en tiempo de ejecución sobre `@nestjs/common`**.

Use este adaptador cuando desee:

- Reemplazar el logger integrado de NestJS durante `NestFactory.create(AppModule, { logger: createNestLogger(...) })` conservando nombres de contexto (`module`), trazas de pila y `setLogLevels()` dinámico.
- Inyectar la instancia de `@co-company/logger` en proveedores de NestJS mediante `CO_LOGGER_TOKEN`.
- Vincular IDs de correlación y registrar peticiones HTTP completadas con latencia TC39 `Temporal` dentro de `MiddlewareConsumer.apply(...)` (compatible tanto con NestJS sobre Express como sobre Fastify).
- Registrar excepciones de manera uniforme dentro de clases `ExceptionFilter` con `@Catch()`, incluyendo nombre de clase, handler, estado HTTP y URL saneada.

### Dependencia *peer*

| Paquete | Rango de versión | Opcional |
| --- | --- | --- |
| `@nestjs/common` | `>=10.0.0 <12.0.0` | Sí |

---

## Referencia de API

### Constantes y tipos

| Símbolo | Clase | Valor / Definición | Descripción |
| --- | --- | --- | --- |
| `CO_LOGGER_TOKEN` | `const` | `Symbol.for('@co-company/logger')` | Símbolo global para registrar `@co-company/logger` en contenedores DI de NestJS. Nota: es distinto del token de Angular (`Symbol.for('@co-company/logger/angular')`). |
| `NestLogLevel` | `type` | `'log' \| 'error' \| 'warn' \| 'debug' \| 'verbose' \| 'fatal'` | Unión estándar de niveles de NestJS. |

### Mapeo de niveles (`NestLogLevel` → `LogLevel`)

| Nivel NestJS | Nivel base `@co-company/logger` | Orden de prioridad |
| --- | --- | --- |
| `'verbose'` | `'trace'` | 1 (más bajo) |
| `'debug'` | `'debug'` | 2 |
| `'log'` | `'info'` | 3 |
| `'warn'` | `'warn'` | 4 |
| `'error'` | `'error'` | 5 |
| `'fatal'` | `'fatal'` | 6 (más alto) |

Llamar a `setLogLevels([])` establece el nivel del logger subyacente en `'silent'`. Cuando el arreglo no está vacío, `setLogLevels(levels)` elige el nivel coincidente de menor prioridad dentro de `['trace', 'debug', 'info', 'warn', 'error', 'fatal']` (con respaldo `'info'`).

---

### Interfaces

#### `NestLoggerServiceLike`

Equivalente estructural de `LoggerService` de `@nestjs/common`.

| Método | Firma | Requerido |
| --- | --- | --- |
| `log` | `(message: unknown, ...optionalParams: unknown[]) => void` | Sí |
| `error` | `(message: unknown, ...optionalParams: unknown[]) => void` | Sí |
| `warn` | `(message: unknown, ...optionalParams: unknown[]) => void` | Sí |
| `debug` | `(message: unknown, ...optionalParams: unknown[]) => void` | No |
| `verbose` | `(message: unknown, ...optionalParams: unknown[]) => void` | No |
| `fatal` | `(message: unknown, ...optionalParams: unknown[]) => void` | No |
| `setLogLevels` | `(levels: NestLogLevel[]) => void` | No |

#### `NestHttpRequestLike`

| Propiedad | Tipo | Requerida | Descripción |
| --- | --- | --- | --- |
| `method` | `string` | No | Método HTTP (por defecto `'GET'` en el middleware y `'UNKNOWN'` en `logNestException`). |
| `originalUrl` | `string` | No | URL preferida para el registro. |
| `url` | `string` | No | URL de respaldo cuando `originalUrl` no está definido. |
| `headers` | `Readonly<Record<string, string \| string[] \| undefined>>` | No | Mapa de cabeceras en minúsculas. |

#### `NestHttpResponseLike`

| Propiedad | Tipo | Requerida | Descripción |
| --- | --- | --- | --- |
| `statusCode` | `number` | No | Código de estado HTTP (por defecto `200` en el middleware). |
| `writableEnded` | `boolean` | No | Usado internamente por el listener `finish`/`close` para detectar respuestas abortadas. |
| `setHeader` | `(name: string, value: string) => unknown` | No | Setter de cabecera estilo Node/Express. |
| `header` | `(name: string, value: string) => unknown` | No | Setter de cabecera estilo Fastify. |
| `on` | `(event: 'finish' \| 'close', listener: () => void) => unknown` | No | Hook de eventos para detectar finalización o aborto. |

> `createNestLoggerMiddleware` invoca tanto `res.setHeader?.(...)` como `res.header?.(...)`, asegurando compatibilidad con los adaptadores HTTP de Express y Fastify en NestJS.

#### `NestMiddlewareOptions`

| Opción | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `logger` | `Logger \| undefined` | `defaultLogger` (`@co-company/logger`) | Instancia de logger destino. |
| `contextStore` | `LogContextStore` | `defaultLogContext` | Almacén `AsyncLocalStorage` donde se vincula el contexto. |
| `correlationHeader` | `string` | `'x-correlation-id'` | Cabecera de correlación (convertida a minúsculas internamente). |
| `validateUuid` | `boolean` | `false` | Cuando es `true`, exige sintaxis UUID (`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`). Cuando es `false`, permite caracteres seguros `^[A-Za-z0-9._:/-]{1,128}$`. Nota: el valor por defecto aquí es `false` (a diferencia de Express `createExpressContextMiddleware`, cuyo valor por defecto es `true`). |
| `extractContext` | `(req: NestHttpRequestLike) => LogContext` | `undefined` | Extractor opcional que devuelve campos adicionales combinados antes de `correlationId`. El `correlationId` del middleware siempre tiene prioridad. |

#### `NestExecutionContextLike`

Equivalente estructural de `ArgumentsHost` / `ExecutionContext` de NestJS.

| Método | Firma | Requerido |
| --- | --- | --- |
| `getClass` | `() => { readonly name?: string }` | No |
| `getHandler` | `() => { readonly name?: string }` | No |
| `switchToHttp` | `() => { getRequest<T = NestHttpRequestLike>(): T; getResponse<T = NestHttpResponseLike>(): T }` | Sí |

#### `NestObservableLike<T = unknown>`

Interfaz observable estructural compatible con RxJS para interceptores personalizados de NestJS.

| Método | Firma | Requerido |
| --- | --- | --- |
| `pipe` | `(...operators: unknown[]) => NestObservableLike<T>` | Sí |
| `subscribe` | `(observer: { next?: (v: T) => void; error?: (e: unknown) => void; complete?: () => void }) => unknown` | No |

#### `NestCallHandlerLike<T = unknown>`

Equivalente estructural de `CallHandler` de NestJS.

| Método | Firma | Requerido |
| --- | --- | --- |
| `handle` | `() => NestObservableLike<T>` | Sí |

---

### Clases

#### `NestLoggerAdapter implements NestLoggerServiceLike`

```ts
constructor(logger: Logger = defaultLogger)
```

| Método | Mapeo | Descripción |
| --- | --- | --- |
| `log(message, ...optionalParams)` | `info` | Despacha mensaje estándar de NestJS con metadatos opcionales y contexto de módulo final. |
| `warn(message, ...optionalParams)` | `warn` | Despacha registro de advertencia. |
| `debug(message, ...optionalParams)` | `debug` | Despacha registro de depuración. |
| `verbose(message, ...optionalParams)` | `trace` | Despacha registro de traza. |
| `fatal(message, ...optionalParams)` | `fatal` | Despacha error fatal aplicando heurísticas de extracción de error/stack. |
| `error(message, ...optionalParams)` | `error` | Despacha error aplicando heurísticas de extracción de error/stack. |
| `setLogLevels(levels)` | `logger.setLevel(...)` | Mapea niveles de NestJS al nivel base de menor prioridad, o `'silent'` si `levels` está vacío. |

**Formateo de mensajes:** Las cadenas se registran tal cual; las instancias de `Error` usan `message.message || message.name`; cualquier otro valor usa `JSON.stringify(message)` con respaldo a `String(message)` (por ejemplo, con referencias circulares o `BigInt`).

**Extracción de contexto y metadatos (`log`, `warn`, `debug`, `verbose`):**
- Si el último parámetro opcional es una cadena recortada no vacía, crea un logger hijo mediante `logger.child({ module: contextName })`.
- Elementos restantes: las instancias `Error` se asignan a `meta.err`; los objetos planos no-arreglo se combinan en `meta`; los demás valores definidos se agrupan en `meta.args`.

**Extracción de error y stack (`error`, `fatal`):**
- Con `1` parámetro opcional:
  - Cadena que contiene `'\n'` y `'at '` → se trata como *stack trace* (envuelta en un `Error` sintético bajo `payload.err`).
  - Cualquier otra cadena → se trata como `contextName` (`logger.child({ module: contextName })`).
  - Instancia `Error` → se guarda en `payload.err`.
  - Objeto no nulo → se combina en `extraMeta`.
- Con `2+` parámetros opcionales:
  - Si el último parámetro es cadena → se trata como `contextName`.
  - Los parámetros anteriores extraen el primer `Error` (`errObj`), la primera cadena (`stack`) y combinan los objetos no nulos en `extraMeta`.

---

### Funciones

| Firma | Parámetros y valores por defecto | Retorno | Errores lanzados | Descripción |
| --- | --- | --- | --- | --- |
| `createNestLogger(logger?: Logger)` | `logger = defaultLogger` | `NestLoggerAdapter` | Ninguno | Fábrica de conveniencia que devuelve `new NestLoggerAdapter(logger)`. |
| `createNestLoggerMiddleware(options?: NestMiddlewareOptions)` | `options = {}` | `(req: NestHttpRequestLike, res: NestHttpResponseLike, next: () => void) => void` | Ninguno | Middleware funcional compatible con `MiddlewareConsumer.apply(...)`. Sanea la cabecera de correlación (generando UUID si falta o es inválida), asigna `setHeader` y `header`, ejecuta `next()` dentro de `store.run(context, ...)` y registra peticiones completadas/abortadas con tiempo transcurrido TC39 `Temporal` (`error` para `>=500`, `warn` para `>=400`, `info` en el resto) con `{ method, path, statusCode, durationMs }`. Siempre sanea las URLs. |
| `logNestException(logger: Logger, exception: unknown, host: NestExecutionContextLike)` | Todos requeridos | `void` | Ninguno | Auxiliar para `ExceptionFilter`. Lee `method` (por defecto `'UNKNOWN'`), `path` saneado (`originalUrl ?? url ?? '/'`), `statusCode` (de `exception.getStatus()` si es invocable, o `500`), `module` (`host.getClass?.()?.name`) y `handler` (`host.getHandler?.()?.name`). Registra en `'error'` si `statusCode >= 500`, de lo contrario en `'warn'`, con mensaje `` `Exception in ${method} ${path}` `` y `{ method, path, statusCode, handler, err: exception }`. |

---

## Ejemplos de uso

### 1. Inicio rápido — Arranque de NestJS y proveedor DI

```ts
// main.ts
import { NestFactory } from '@nestjs/core';
import { configureLogger } from '@co-company/logger';
import { createNestLogger } from '@co-company/logger/nestjs';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  configureLogger({
    project: 'commerce-suite',
    service: 'catalog-api',
    environment: 'production',
    level: 'info',
    format: 'json',
  });

  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });

  app.useLogger(createNestLogger());
  await app.listen(3000);
}

void bootstrap();
```

```ts
// logger.module.ts
import { Global, Module } from '@nestjs/common';
import { logger } from '@co-company/logger';
import { CO_LOGGER_TOKEN } from '@co-company/logger/nestjs';

@Global()
@Module({
  providers: [
    {
      provide: CO_LOGGER_TOKEN,
      useValue: logger,
    },
  ],
  exports: [CO_LOGGER_TOKEN],
})
export class LoggerModule {}
```

### 2. Middleware de contexto de correlación y registro HTTP en `AppModule`

```ts
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { createNestLoggerMiddleware } from '@co-company/logger/nestjs';

@Module({})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(
        createNestLoggerMiddleware({
          correlationHeader: 'x-correlation-id',
          validateUuid: true,
          extractContext: (req) => {
            const tenant = req.headers?.['x-tenant-id'];
            return typeof tenant === 'string' ? { tenantId: tenant } : {};
          },
        }),
      )
      .forRoutes('*');
  }
}
```

### 3. Filtro global de excepciones con `logNestException`

```ts
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
} from '@nestjs/common';
import type { Logger } from '@co-company/logger';
import { CO_LOGGER_TOKEN, logNestException } from '@co-company/logger/nestjs';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(@Inject(CO_LOGGER_TOKEN) private readonly logger: Logger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    logNestException(this.logger, exception, host);

    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const response = host.switchToHttp().getResponse<{
      status(code: number): { json(body: unknown): void };
    }>();

    response.status(status).json({
      statusCode: status,
      timestamp: Temporal.Now.instant().toString(),
      message: exception instanceof HttpException ? exception.message : 'Internal server error',
    });
  }
}
```

### 4. Uso directo de `NestLoggerAdapter` con metadatos y niveles dinámicos

```ts
import { createLogger } from '@co-company/logger';
import { NestLoggerAdapter } from '@co-company/logger/nestjs';

const coreLogger = createLogger({
  service: 'worker-api',
  level: 'debug',
  format: 'json',
});

const nestLogger = new NestLoggerAdapter(coreLogger);

// La cadena final crea un logger hijo con { module: 'InvoiceSyncService' }
nestLogger.log('Ciclo de sincronización iniciado', { batchSize: 120 }, 'InvoiceSyncService');

// Error con objeto Error y nombre de contexto
const err = new Error('Tiempo de espera agotado');
nestLogger.error('Sincronización fallida', err, 'InvoiceSyncService');

// Restringir dinámicamente la salida solo a advertencias y errores
nestLogger.setLogLevels(['warn', 'error', 'fatal']);

// Silenciar completamente mediante un arreglo vacío
nestLogger.setLogLevels([]);
```

---

## Ver también

- [README del paquete](../../README.es.md)
- [Arquitectura](../ARCHITECTURE.es.md)
- [`@co-company/logger/express`](./express.es.md)
- [`@co-company/logger/fastify`](./fastify.es.md)
