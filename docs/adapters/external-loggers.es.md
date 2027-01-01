> **Idioma:** [English](./external-loggers.md) | **Español** · [README del paquete](../../README.es.md)

# Adaptadores de Loggers Externos (Pino, Winston, OpenTelemetry, Consola, Bunyan, Log4js)

Adaptadores sin dependencias de runtime (*zero-dependency*) y 100 % *tree-shakeables* para conectar `@co-company/logger` con los loggers más usados de npm en **ambas direcciones**:

1. **Transport (`CoLogger` → Logger externo):** Conserva la redacción automática de secretos, timestamps TC39 `Temporal`, contexto `AsyncLocalStorage` e interceptores de `@co-company/logger`, enviando el registro ya sanitizado hacia una instancia existente de Pino, Winston, OpenTelemetry Logs, Consola, Bunyan o Log4js.
2. **Bridge (`Logger externo` → `CoLogger`):** Expone tu `CoLogger` central con la interfaz de Pino, Winston, OpenTelemetry, Consola, Bunyan o Log4js para que librerías de terceros (Fastify, BullMQ, TypeORM, etc.) escriban unificadamente a través de `@co-company/logger`.

Los 6 adaptadores tienen **cero imports de `node:*`**, por lo que funcionan en Node.js, Edge, navegador, SSR y Angular (`>= 22`).

---

## Puntos de entrada

| Logger | Subpaths | Transport (`CoLogger → Ext`) | Bridge (`Ext → CoLogger`) |
| --- | --- | --- | --- |
| **Pino** | `@co-company/logger/pino` · `@co-company/logger/adapters/pino` | `PinoTransport` / `createPinoTransport` | `asPinoLogger` / `createPinoBridge` |
| **Winston** | `@co-company/logger/winston` · `@co-company/logger/adapters/winston` | `WinstonTransport` / `createWinstonTransport` | `asWinstonLogger` / `createWinstonBridge` |
| **OpenTelemetry Logs** | `@co-company/logger/otel` · `@co-company/logger/adapters/otel` | `OtelTransport` / `createOtelTransport` | `asOtelLogger` / `createOtelBridge` |
| **Consola** | `@co-company/logger/consola` · `@co-company/logger/adapters/consola` | `ConsolaTransport` / `createConsolaTransport` | `asConsolaLogger` / `createConsolaBridge` |
| **Bunyan** | `@co-company/logger/bunyan` · `@co-company/logger/adapters/bunyan` | `BunyanTransport` / `createBunyanTransport` | `asBunyanLogger` / `createBunyanBridge` |
| **Log4js** | `@co-company/logger/log4js` · `@co-company/logger/adapters/log4js` | `Log4jsTransport` / `createLog4jsTransport` | `asLog4jsLogger` / `createLog4jsBridge` |

Todos los transports y bridges también se re-exportan desde `@co-company/logger/angular`, y los 6 transports desde `@co-company/logger/transports`.

---

## Ejemplos

### 1. Pino (Transport + Bridge + `loggerInstance` en Fastify)

```ts
import pino from 'pino';
import Fastify from 'fastify';
import { createLogger } from '@co-company/logger';
import { createPinoTransport, asPinoLogger } from '@co-company/logger/pino';
import { createFastifyLoggerInstance } from '@co-company/logger/fastify';

// A) Transport: CoLogger (redacción + Temporal + ALS) -> instancia Pino existente
const pinoInstance = pino({ level: 'debug' });
const appLogger = createLogger({
  service: 'orders-api',
  transports: [createPinoTransport({ pino: pinoInstance })],
});
appLogger.info('Orden pagada', { cardNumber: '4111-1111-1111-1111', orderId: 'ord-42' });

// B) Bridge: Fastify o librerías externas que esperan Pino -> CoLogger
const fastify = Fastify({ loggerInstance: createFastifyLoggerInstance(appLogger) });
const pinoFacade = asPinoLogger(appLogger);
pinoFacade.child({ module: 'queue' }).warn({ retries: 2 }, 'Tarea retrasada');
```

### 2. Winston (Transport + Mapa de niveles + Bridge)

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

// Bridge: librerías que requieren interfaz Winston -> CoLogger
const winstonFacade = asWinstonLogger(logger);
winstonFacade.log({ level: 'warn', message: 'Cuota al 90%', tenantId: 't-1' });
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

// Mapea automáticamente severityNumber (1..24), service.name, trace_id, span_id y exception.*
logger.error(new Error('Stripe 502'), 'Cobro fallido');

// Bridge: redirige llamadas OTEL emit() hacia CoLogger
const otelBridge = asOtelLogger(logger);
otelBridge.emit({ severityNumber: 13, body: 'Latencia alta', attributes: { p99Ms: 920 } });
```

### 4. Consola (Transport con `withTag` + Bridge)

```ts
import { consola } from 'consola';
import { createLogger } from '@co-company/logger';
import { createConsolaTransport, asConsolaLogger } from '@co-company/logger/consola';

const logger = createLogger({
  service: 'cli-tools',
  module: 'deploy',
  transports: [createConsolaTransport({ consola })],
});

logger.info('Artefacto subido', { sizeMb: 14 });

const consolaBridge = asConsolaLogger(logger);
consolaBridge.withTag('migrations').success('Esquema actualizado');
```

### 5. Bunyan y Log4js

```ts
import { createLogger } from '@co-company/logger';
import { createBunyanTransport, asBunyanLogger } from '@co-company/logger/bunyan';
import { createLog4jsTransport, asLog4jsLogger } from '@co-company/logger/log4js';

// Reenviar a instancias existentes de Bunyan / Log4js
const logger = createLogger({
  service: 'legacy-gateway',
  transports: [
    createBunyanTransport({ bunyan: existingBunyan }),
    createLog4jsTransport({ log4js: existingLog4js }),
  ],
});

// Exponer bridges compatibles con Bunyan / Log4js
const bunyanFacade = asBunyanLogger(logger);
const log4jsFacade = asLog4jsLogger(logger);
bunyanFacade.info({ jobId: 7 }, 'Lote finalizado');
log4jsFacade.mark('Punto de auditoría');
```

### 6. Angular (`provideCoLogger` con Transports externos)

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
