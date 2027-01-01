# `@co-company/logger`

> **Idioma:** [English](./README.md) | **Español**

Sistema de logging centralizado, estructurado, **nativo en TC39 Temporal API** y sin dependencias de ejecución para **C. O. Company** en Node.js `>=26`, navegadores y Angular `>=22 <24`.

- **Cero dependencias de runtime** y salida dual **ESM + CJS** con tipos `.d.ts`.
- **100 % TC39 `Temporal` API** (cero usos de `Date` legado).
- **Redacción automática de secretos y PII** (`password`, `token`, `authorization`, `apiKey`, `cookie`, tarjetas, JWTs y protección contra *log injection*).
- **Configurable y silenciable desde fuera** (`setLevel()`, `setTransports()`, `silence()`, `configureDefaultLogger()`, `silenceDefaultLogger()`).
- **Punto de entrada para navegador** (`@co-company/logger/browser`) sin imports `node:*` + **adaptador DI para Angular** (`@co-company/logger/angular`).
- **Adaptadores opcionales** para Express, NestJS, Fastify, Koa, Hono y Angular.

---

## Instalación

```bash
npm install @co-company/logger
```

**Requisitos:** `Node.js >= 26.0.0` (con `Temporal` nativo). Las *peer dependencies* son opcionales y solo se requieren si usas el adaptador del framework correspondiente (`@angular/core >=22.0.0 <24.0.0`, `@nestjs/common`, `express`, `fastify`, `koa`, `hono`).

---

## Puntos de entrada (Subpath Exports)

| Subruta | Propósito |
| --- | --- |
| `@co-company/logger` | Logger principal Node.js (`logger`, `configureLogger`, `getLogger`, `isLoggerConfigured`, `resetLogger`, `createLogger`, `createLogInterceptor`, `CoLogger`, `getDefaultLogger`, `configureDefaultLogger`, `silenceDefaultLogger`), niveles, formateadores, redactor, serializadores, store de contexto y transportes |
| `@co-company/logger/browser` | Punto de entrada para navegador / SSR / Web Worker (`browserLogger`, `logger`, `configureBrowserLogger`, `getBrowserLogger`, `resetBrowserLogger`, `createBrowserLogger`, `createLogInterceptor`, `BrowserConsoleTransport`, `MemoryTransport`, `CallbackTransport`) — cero imports `node:*` |
| `@co-company/logger/angular` | Integración DI para Angular `>=22 <24` (`CO_LOGGER_TOKEN`, `provideCoLogger`, `createAngularLogger`) |
| `@co-company/logger/transports` | Transportes independientes (`ConsoleTransport`, `BrowserConsoleTransport`, `FileTransport`, `RotatingFileTransport`, `StreamTransport`, `CallbackTransport`, `MemoryTransport`) |
| `@co-company/logger/security` | Utilidades de sanitización (`createRedactor`, `DEFAULT_SENSITIVE_KEYS`, `DEFAULT_SENSITIVE_KEY_PATTERNS`) |
| `@co-company/logger/context` | Contexto asíncrono con `AsyncLocalStorage` (`LogContextStore`, `runWithLogContext`, `getLogContext`, `updateLogContext`) |
| `@co-company/logger/express` | Middleware de logging y correlación para Express (`createExpressLoggerMiddleware`) |
| `@co-company/logger/nestjs` | Adaptador compatible con `LoggerService` de NestJS (`NestCoLogger`, `createNestLogger`) |
| `@co-company/logger/fastify` | Plugin de hooks de logging para Fastify (`createFastifyLoggerPlugin`) |
| `@co-company/logger/koa` | Middleware de logging para Koa (`createKoaLoggerMiddleware`) |
| `@co-company/logger/hono` | Middleware de logging para Hono (`createHonoLoggerMiddleware`) |

---

## 1. Crear y configurar un Logger

`createLogger(config)` crea una instancia aislada por proyecto, servicio y entorno (`development`, `test`, `production`).

### Niveles de logging
Ordenados de menor a mayor severidad:
`trace` → `debug` → `info` → `warn` → `error` → `fatal` (además de `silent` para silenciar toda salida).

```ts
import { createLogger } from '@co-company/logger';

const logger = createLogger({
  project: 'billing-platform',
  service: 'invoices-api',
  module: 'checkout',
  version: '2.1.0',
  environment: 'production', // 'development' | 'test' | 'production'
  level: 'info',             // 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal' | 'silent'
  format: 'json',            // 'pretty' | 'json' | LogFormatter personalizado
  jsonPreset: 'standard',    // 'standard' | 'otel'
  timestamp: 'iso',          // 'iso' | 'local' | 'time' | 'epochMs' | 'none'
  colors: 'auto',            // true | false | 'auto'
  defaultContext: { region: 'us-east-1' },
});

logger.info('Factura emitida', { invoiceId: 'inv_102', amount: 49.99 });
logger.warn('Respuesta lenta de pasarela de pago', { latencyMs: 1420 });
logger.error('Error al cobrar al cliente', { err: new Error('Tarjeta rechazada'), customerId: 'cus_9' });
```

### Logger global de aplicación e interceptores (`configureLogger`, `logger`, `createLogInterceptor`)
Configura un único logger compartido una sola vez en `root.ts` / `main.ts` (incluyendo `interceptors`, `transports`, `redaction` y `defaultContext`) e importa `logger` (o crea `logger.child({ module })` a nivel de módulo) desde cualquier archivo. Las instancias creadas con `createLogger(...)` siguen siendo independientes; los adaptadores (`express`, `fastify`, `koa`, `hono`, `nestjs`, `angular`) usan el `logger` global automáticamente si omites la opción `logger`.

```ts
// root.ts (una sola vez al iniciar)
import { configureLogger, createLogInterceptor } from '@co-company/logger';

configureLogger({
  service: 'orders-api',
  level: 'info',
  interceptors: [
    createLogInterceptor((record) => ({
      ...record,
      context: { ...(record.context ?? {}), region: 'us-central1' },
    }), { name: 'region-tag' }),
    createLogInterceptor((record) => (record.message.includes('healthz') ? false : record), {
      name: 'drop-healthz',
    }),
  ],
});

// users.service.ts (seguro aunque se importe antes de ejecutar `configureLogger`)
import { logger } from '@co-company/logger';

const log = logger.child({ module: 'users' });
log.info('Usuario actualizado', { userId: 'u-1' });
```

### Presets por entorno y variables de entorno
`resolveConfigFromEnv(env)` lee variables estándar (`NODE_ENV`, `LOG_LEVEL`, `LOG_FORMAT`, `LOG_COLORS`, `SERVICE_NAME`) y aplica `ENVIRONMENT_PRESETS`:

```ts
import { createLogger, resolveConfigFromEnv } from '@co-company/logger';

const logger = createLogger({
  ...resolveConfigFromEnv(process.env),
  service: 'orders-worker',
});
```

---

## 2. Loggers hijos, control externo y silenciamiento

Cada logger permite crear instancias hijas con contexto fijo (`child(bindings)`) y ajustar nivel, transportes o silencio en tiempo de ejecución:

```ts
const authLogger = logger.child({ module: 'auth', tenantId: 'co-01' });
authLogger.info('Sesión iniciada', { userId: 'usr_42' });

// Cambiar nivel en caliente
logger.setLevel('debug');

// Reemplazar destinos en tiempo de ejecución
logger.setTransports([customTransport]);

// Silenciar completamente (ideal en tests o CLIs silenciosos)
logger.silence();
```

### Logger compartido por defecto
Para librerías o módulos que comparten un logger global:

```ts
import {
  configureDefaultLogger,
  getDefaultLogger,
  silenceDefaultLogger,
} from '@co-company/logger';

configureDefaultLogger({ service: 'mi-servicio', level: 'info', format: 'pretty' });
getDefaultLogger().info('Aplicación iniciada');

// En pruebas unitarias:
silenceDefaultLogger();
```

---

## 3. Propagación de contexto (`AsyncLocalStorage`)

`@co-company/logger/context` propaga automáticamente `correlationId`, `requestId`, `userId` u otros campos a todos los logs emitidos dentro de un flujo asíncrono sin pasar el logger por cada función.

```ts
import { createLogger } from '@co-company/logger';
import { runWithLogContext, updateLogContext } from '@co-company/logger/context';

const logger = createLogger({ service: 'payments-api' });

await runWithLogContext({ correlationId: 'corr-987', requestId: 'req-123' }, async () => {
  logger.info('Validando carrito'); // incluye correlationId y requestId automáticamente
  updateLogContext({ userId: 'usr_77' });
  logger.info('Procesando cobro');  // ahora incluye también userId
});
```

---

## 4. Transportes

Todos implementan `LogTransport` (`{ name, minLevel?, format?, log(record, formatted), flush?(), close?() }`):

| Transporte | Descripción |
| --- | --- |
| `ConsoleTransport` | Escribe a `process.stdout` / `process.stderr` en Node.js (colores ANSI o JSON). |
| `BrowserConsoleTransport` | Transporte seguro para navegador/DevTools (encapsula la salida con `sink` personalizable). |
| `FileTransport` | Añade registros formateados a un archivo en disco. |
| `RotatingFileTransport` | Rotación por tamaño de archivo (`maxSizeBytes`, `maxFiles`). |
| `StreamTransport` | Escribe hacia cualquier `Writable` stream de Node.js. |
| `CallbackTransport` | Reenvía cada `(record, formatted)` a una función propia (Sentry, Datadog, Loki, etc.). |
| `MemoryTransport` | Almacena registros en memoria (`entries`) — ideal para aserciones en Vitest. |

```ts
import {
  createLogger,
  ConsoleTransport,
  RotatingFileTransport,
  CallbackTransport,
} from '@co-company/logger';

const logger = createLogger({
  service: 'media-gateway',
  transports: [
    new ConsoleTransport({ minLevel: 'info' }),
    new RotatingFileTransport({
      filePath: './logs/app.log',
      maxSizeBytes: 10 * 1024 * 1024,
      maxFiles: 5,
      minLevel: 'warn',
    }),
    new CallbackTransport({
      minLevel: 'error',
      onLog: (record) => {
        // Enviar alertas críticas a un sistema de observabilidad externo
      },
    }),
  ],
});
```

---

## 5. Redacción automática de información sensible y serialización

`createRedactor` redacta automáticamente campos sensibles (`password`, `token`, `secret`, `authorization`, `apiKey`, `cookie`, tarjetas, JWTs) y neutraliza saltos de línea para prevenir *log injection*.

```ts
import { createLogger, createRedactor } from '@co-company/logger';

const logger = createLogger({
  service: 'auth-api',
  redaction: {
    keys: ['pinCode', 'nationalId'],
    replacement: '[MASKED]',
  },
});

logger.info('Intento de acceso', {
  email: 'user@example.com',
  password: 'super-secret-password', // se registra como "[MASKED]"
  pinCode: '1234',                   // se registra como "[MASKED]"
});

// Uso independiente del redactor:
const redactor = createRedactor({ keys: ['iban'] });
const safePayload = redactor.redact({ iban: 'ES9121000418450200051332', user: 'ana' });
```

Referencias circulares, `BigInt`, `Map`, `Set`, causas encadenadas de `Error` y *stack traces* se serializan de forma segura mediante `serializeValue`, `serializeError` y `safeJsonStringify`.

---

## 6. Uso en navegador y Angular (`>=22 <24`)

```ts
import { createBrowserLogger } from '@co-company/logger/browser';

const browserLogger = createBrowserLogger({
  service: 'web-portal',
  level: 'info',
});
browserLogger.info('Vista renderizada', { path: '/dashboard' });
```

```ts
// Configuración en aplicación standalone Angular >= 22 (<24)
import { provideCoLogger } from '@co-company/logger/angular';

export const appConfig = {
  providers: [
    provideCoLogger({ service: 'admin-ui', level: 'warn' }),
  ],
};
```

---

## 7. Adaptadores para frameworks backend

### Express
```ts
import express from 'express';
import { createLogger } from '@co-company/logger';
import { createExpressLoggerMiddleware } from '@co-company/logger/express';

const app = express();
const logger = createLogger({ service: 'express-api' });
app.use(createExpressLoggerMiddleware(logger));
```

### NestJS
```ts
import { NestFactory } from '@nestjs/core';
import { createLogger } from '@co-company/logger';
import { createNestLogger } from '@co-company/logger/nestjs';

const logger = createLogger({ service: 'nest-api' });
const app = await NestFactory.create(AppModule, {
  logger: createNestLogger(logger),
});
```

### Fastify, Koa y Hono
```ts
import { createFastifyLoggerPlugin } from '@co-company/logger/fastify';
import { createKoaLoggerMiddleware } from '@co-company/logger/koa';
import { createHonoLoggerMiddleware } from '@co-company/logger/hono';
```

---

## Documentación detallada (`docs/`)

Cada módulo, transporte, utilidad de seguridad/contexto y adaptador de framework cuenta con una guía bilingüe dedicada con tablas completas de tipos/interfaces/clases/funciones y múltiples ejemplos concretos:

| Carpeta | Guías |
| --- | --- |
| **Arquitectura** | [ARCHITECTURE](./docs/ARCHITECTURE.es.md) |
| **`docs/core/`** | [logger](./docs/core/logger.es.md) · [levels-and-time](./docs/core/levels-and-time.es.md) · [formatters-and-serialization](./docs/core/formatters-and-serialization.es.md) |
| **`docs/security-and-context/`** | [security](./docs/security-and-context/security.es.md) · [context](./docs/security-and-context/context.es.md) · [browser](./docs/security-and-context/browser.es.md) |
| **`docs/transports/`** | [console-and-stream](./docs/transports/console-and-stream.es.md) · [file](./docs/transports/file.es.md) · [memory-callback-browser](./docs/transports/memory-callback-browser.es.md) |
| **`docs/adapters/`** | [external-loggers](./docs/adapters/external-loggers.es.md) · [angular](./docs/adapters/angular.es.md) · [express](./docs/adapters/express.es.md) · [nestjs](./docs/adapters/nestjs.es.md) · [fastify](./docs/adapters/fastify.es.md) · [koa](./docs/adapters/koa.es.md) · [hono](./docs/adapters/hono.es.md) · [compat](./docs/adapters/compat.es.md) |

---

## Comandos

```bash
npm run check:policy     # Verifica Node >= 26, solo Temporal (cero Date) y docs bilingües
npm run typecheck        # Chequeo estricto de TypeScript
npm run lint             # ESLint (no-console: error)
npm run build            # Compilación dual ESM + CJS + DTS
npm test                 # Suite de pruebas Vitest
npm run test:integration # Prueba smoke ESM/CJS y empaquetado npm
npm run docs:api         # Genera referencia HTML con TypeDoc en docs/api/
```
