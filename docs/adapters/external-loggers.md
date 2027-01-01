> **Language:** **English** | [Español](./external-loggers.es.md) · [Package README](../../README.md)

# External Logger Adapters (Pino, Winston, OpenTelemetry, Consola, Bunyan, Log4js)

Zero-runtime-dependency, tree-shakeable adapters connecting `@co-company/logger` with the most widely used npm logging ecosystems in **both directions**:

1. **Transport (CoLogger → External Logger):** Keep `@co-company/logger`'s automatic secret redaction, TC39 `Temporal` timestamps, `AsyncLocalStorage` context, and interceptors, while forwarding structured records to an existing Pino, Winston, OpenTelemetry Logs, Consola, Bunyan, or Log4js instance.
2. **Bridge (External Logger API → CoLogger):** Wrap your central `CoLogger` inside a Pino/Winston/OpenTelemetry/Consola/Bunyan/Log4js-compatible facade so third-party libraries (Fastify, BullMQ, TypeORM, etc.) log through `@co-company/logger` seamlessly.

All 6 adapters have **zero `node:*` imports**, making them safe in Node.js, Edge runtimes, browsers, SSR, and Angular (`>= 22`).

---

## Subpath Exports

| Logger | Subpath Imports | Transport (`CoLogger → Ext`) | Bridge (`Ext → CoLogger`) |
| --- | --- | --- | --- |
| **Pino** | `@co-company/logger/pino` · `@co-company/logger/adapters/pino` | `PinoTransport` / `createPinoTransport` | `asPinoLogger` / `createPinoBridge` |
| **Winston** | `@co-company/logger/winston` · `@co-company/logger/adapters/winston` | `WinstonTransport` / `createWinstonTransport` | `asWinstonLogger` / `createWinstonBridge` |
| **OpenTelemetry Logs** | `@co-company/logger/otel` · `@co-company/logger/adapters/otel` | `OtelTransport` / `createOtelTransport` | `asOtelLogger` / `createOtelBridge` |
| **Consola** | `@co-company/logger/consola` · `@co-company/logger/adapters/consola` | `ConsolaTransport` / `createConsolaTransport` | `asConsolaLogger` / `createConsolaBridge` |
| **Bunyan** | `@co-company/logger/bunyan` · `@co-company/logger/adapters/bunyan` | `BunyanTransport` / `createBunyanTransport` | `asBunyanLogger` / `createBunyanBridge` |
| **Log4js** | `@co-company/logger/log4js` · `@co-company/logger/adapters/log4js` | `Log4jsTransport` / `createLog4jsTransport` | `asLog4jsLogger` / `createLog4jsBridge` |

All transports and bridges are also re-exported from `@co-company/logger/angular` (browser/Angular DI) and all 6 transports are exported from `@co-company/logger/transports`.

---

## Examples

### 1. Pino (Transport + Bridge + Fastify `loggerInstance`)

```ts
import pino from 'pino';
import Fastify from 'fastify';
import { createLogger } from '@co-company/logger';
import { createPinoTransport, asPinoLogger } from '@co-company/logger/pino';
import { createFastifyLoggerInstance } from '@co-company/logger/fastify';

// A) Transport: CoLogger (redaction + Temporal + ALS) -> existing Pino sink
const pinoInstance = pino({ level: 'debug' });
const appLogger = createLogger({
  service: 'orders-api',
  transports: [createPinoTransport({ pino: pinoInstance })],
});
appLogger.info('Order paid', { cardNumber: '4111-1111-1111-1111', orderId: 'ord-42' });

// B) Bridge: Fastify or third-party library expecting Pino -> CoLogger
const fastify = Fastify({ loggerInstance: createFastifyLoggerInstance(appLogger) });
const pinoFacade = asPinoLogger(appLogger);
pinoFacade.child({ module: 'queue' }).warn({ retries: 2 }, 'Job delayed');
```

### 2. Winston (Transport + Custom Level Map + Bridge)

```ts
import winston from 'winston';
import { createLogger } from '@co-company/logger';
import { createWinstonTransport, asWinstonLogger } from '@co-company/logger/winston';

const winstonInstance = winston.createLogger({
  level: 'silly',
  transports: [new winston.transports.Console()],
});

const logger = createLogger({
  service: 'billing-api',
  transports: [
    createWinstonTransport({
      winston: winstonInstance,
      levelMap: { fatal: 'error', trace: 'silly' },
    }),
  ],
});

// Bridge: pass to libraries expecting a Winston logger
const winstonFacade = asWinstonLogger(logger);
winstonFacade.log({ level: 'warn', message: 'Quota at 90%', tenantId: 't-1' });
```

### 3. OpenTelemetry Logs (`@opentelemetry/api-logs`)

```ts
import { logs } from '@opentelemetry/api-logs';
import { createLogger } from '@co-company/logger';
import { createOtelTransport, asOtelLogger } from '@co-company/logger/otel';

const otelLogger = logs.getLogger('payments-service', '1.0.0');

const logger = createLogger({
  service: 'payments-service',
  transports: [
    createOtelTransport({
      otelLogger,
      defaultAttributes: { 'cloud.region': 'us-east-1' },
    }),
  ],
});

// Automatically maps severityNumber (1..24), service.name, trace_id, span_id, and exception.*
logger.error(new Error('Stripe 502'), 'Charge failed');

// Bridge: route OTEL emit() calls into CoLogger
const otelBridge = asOtelLogger(logger);
otelBridge.emit({ severityNumber: 13, body: 'High latency', attributes: { p99Ms: 920 } });
```

### 4. Consola (Transport with `withTag` + Bridge)

```ts
import { consola } from 'consola';
import { createLogger } from '@co-company/logger';
import { createConsolaTransport, asConsolaLogger } from '@co-company/logger/consola';

const logger = createLogger({
  service: 'cli-tools',
  module: 'deploy',
  transports: [createConsolaTransport({ consola })],
});

logger.info('Artifact uploaded', { sizeMb: 14 });

const consolaBridge = asConsolaLogger(logger);
consolaBridge.withTag('migrations').success('Schema up to date');
```

### 5. Bunyan & Log4js

```ts
import { createLogger } from '@co-company/logger';
import { createBunyanTransport, asBunyanLogger } from '@co-company/logger/bunyan';
import { createLog4jsTransport, asLog4jsLogger } from '@co-company/logger/log4js';

// Forward to existing Bunyan / Log4js loggers
const logger = createLogger({
  service: 'legacy-gateway',
  transports: [
    createBunyanTransport({ bunyan: existingBunyan }),
    createLog4jsTransport({ log4js: existingLog4js }),
  ],
});

// Expose Bunyan / Log4js bridges for legacy consumers
const bunyanFacade = asBunyanLogger(logger);
const log4jsFacade = asLog4jsLogger(logger);
bunyanFacade.info({ jobId: 7 }, 'Batch finished');
log4jsFacade.mark('Audit checkpoint');
```

### 6. Angular (`provideCoLogger` with External Transports)

```ts
// app.config.ts
import { type ApplicationConfig } from '@angular/core';
import { provideCoLogger } from '@co-company/angular/services';
import { createOtelTransport } from '@co-company/logger/otel';

export const appConfig: ApplicationConfig = {
  providers: [
    provideCoLogger({
      service: 'web-portal',
      level: 'info',
      transports: [
        createOtelTransport({ otelLogger: browserOtelLogger }),
      ],
    }),
  ],
};
```
