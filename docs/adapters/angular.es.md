> **Idioma:** [English](./angular.md) | **Español** · [README del paquete](../../README.es.md)

# `@co-company/logger/angular`

Adaptador liviano de inyección de dependencias (DI) para Angular (`>=22.0.0 <24.0.0`) construido sobre `@co-company/logger/browser`. Tiene **cero importaciones de `node:*`**, **cero dependencias en tiempo de ejecución** y **cero acoplamiento fuerte en tiempo de ejecución a `@angular/core`**.

```ts
import {
  CO_LOGGER_TOKEN,
  createAngularLogger,
  provideCoLogger,
  browserLogger,
  logger,
  BrowserConsoleTransport,
  CallbackTransport,
  MemoryTransport,
  configureBrowserLogger,
  configureDefaultBrowserLogger,
  createBrowserLogger,
  createLogInterceptor,
  getBrowserLogger,
  getDefaultBrowserLogger,
  isBrowserLoggerConfigured,
  resetBrowserLogger,
  resetDefaultBrowserLogger,
  silenceBrowserLogger,
  silenceDefaultBrowserLogger,
  type AngularLoggerOptions,
  type AngularValueProvider,
  type BrowserLoggerConfig,
  type LogInterceptor,
  type LogInterceptorDisposer,
  type LogInterceptorMatcher,
  type Logger,
} from '@co-company/logger/angular';
```

> **Subruta alias:** También se exporta como `@co-company/logger/adapters/angular`.

---

## Descripción general y cuándo usarlo

`@co-company/logger/angular` expone una estructura `ValueProvider` compatible con Angular (`AngularValueProvider<Logger>`), un token de inyección (`CO_LOGGER_TOKEN`) y una fábrica segura para navegador (`createAngularLogger`), además de re-exportaciones esenciales de `@co-company/logger/browser`.

Use este adaptador cuando desee:

- Registrar un logger estructurado, con redacción de secretos y marcas de tiempo nativas TC39 `Temporal`, en aplicaciones Angular *standalone* (`bootstrapApplication`).
- Compartir o reutilizar una instancia preconfigurada de `browserLogger` entre módulos de dominio, servicios, guards e interceptores HTTP.
- Evitar empaquetar módulos integrados de Node.js o agregar `@angular/core` al grafo de ejecución del logger.
- Soportar SSR, detección de cambios sin Zone.js (*zoneless*) y Web Workers de forma segura sin tocar `Zone.js` ni `node:*`.

> **Nota:** Esta subruta expone únicamente utilidades de DI y re-exportaciones del logger de navegador; **no** incluye componentes de UI, directivas, pipes, controles de formulario ni propiedades personalizadas CSS `--co-*`.

### Dependencia *peer*

| Paquete | Rango de versión | Opcional |
| --- | --- | --- |
| `@angular/core` | `>=22.0.0 <24.0.0` | Sí |

---

## Referencia de API

### Exportaciones directas

#### Constantes

| Símbolo | Tipo | Valor | Descripción |
| --- | --- | --- | --- |
| `CO_LOGGER_TOKEN` | `symbol` | `Symbol.for('@co-company/logger/angular')` | Clave de símbolo global compatible con proveedores DI de Angular (`provideCoLogger`) e `inject(CO_LOGGER_TOKEN)`. Es distinta del token del adaptador de NestJS (`Symbol.for('@co-company/logger')`). |

#### Interfaces

##### `AngularValueProvider<T>`

Equivalente estructural de `ValueProvider` de Angular, que permite pasar `provideCoLogger(...)` directamente dentro de `bootstrapApplication(App, { providers: [provideCoLogger(...)] })` sin requerir `@angular/core` al momento de empaquetar.

| Propiedad | Tipo | Requerida | Descripción |
| --- | --- | --- | --- |
| `provide` | `symbol` | Sí | Símbolo del token DI (`CO_LOGGER_TOKEN`). |
| `useValue` | `T` | Sí | Valor asociado al token (instancia de `Logger`). |

##### `AngularLoggerOptions`

Extiende `BrowserLoggerConfig` (definido como `Omit<LoggerConfig, 'includeHostMetadata'> & { readonly sink?: BrowserConsoleSink; readonly passStructuredMeta?: boolean }`).

| Opción | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `instance` | `Logger` | `undefined` | Reutiliza una instancia `Logger` preconfigurada en lugar de crear una nueva. Tiene prioridad sobre el resto de opciones. |
| `service` | `string` | `'angular-app'` | Nombre lógico del servicio incluido en los registros cuando se crea un nuevo logger. |
| `level` | `LogLevelWithSilent` | `ENVIRONMENT_PRESETS[environment].level` (`'debug'` en `'development'`) | Severidad mínima (`'trace' \| 'debug' \| 'info' \| 'warn' \| 'error' \| 'fatal' \| 'silent'`). |
| `environment` | `LogEnvironment` | `'development'` | Preset de entorno (`'development' \| 'test' \| 'staging' \| 'production'`). |
| `format` | `LogOutputFormat \| LogFormatter` | `prettyFormatter` | Formato de salida (`'pretty' \| 'json'`) o un `LogFormatter` personalizado. |
| `jsonPreset` | `JsonSchemaPreset` | `'standard'` | Preset de esquema JSON (`'standard' \| 'gcp' \| 'otel'`). |
| `project` | `string` | `undefined` | Identificador del proyecto incluido en cada registro. |
| `module` | `string` | `undefined` | Identificador del módulo incluido en cada registro. |
| `version` | `string` | `undefined` | Versión de la aplicación incluida en cada registro. |
| `defaultContext` | `LogMeta` | `undefined` | Campos estructurados por defecto combinados en cada registro. |
| `colors` | `ColorMode` | `false` | Modo de color ANSI para el formateador *pretty*. |
| `timestamp` | `TimestampFormat` | `'iso'` cuando `format === 'json'`, de lo contrario `'time'` | Formato de marca de tiempo o función `(instant: Temporal.Instant) => string`. |
| `transports` | `readonly LogTransport[]` | `[new BrowserConsoleTransport({ sink, passStructuredMeta })]` | Transportes que reciben registros formateados. Usa `BrowserConsoleTransport` cuando se omite o está vacío. |
| `interceptors` | `readonly LogInterceptor[]` | `[]` | Lista ordenada de interceptores ejecutados antes de formatear y despachar. |
| `redaction` | `RedactionOptions` | Redacción de secretos activada por defecto | Configura redacción de claves, valores, URLs, cadenas, correos y caracteres de control. |
| `serialization` | `SerializationOptions` | Resuelto con `envPreset.includeStack` | Controla profundidad máxima, truncado de arreglos/cadenas y serialización de errores. |
| `contextStore` | `ContextStoreReader \| false` | `undefined` | Lector de contexto opcional. Pasar `false` desactiva la consulta de contexto. |
| `clock` | `() => Temporal.Instant` | `() => Temporal.Now.instant()` | Fuente de reloj usada para fechar registros. |
| `onTransportError` | `(error: unknown, transportName: string) => void` | `() => undefined` | Callback invocado si un transporte lanza una excepción durante `write()`. |
| `sink` | `BrowserConsoleSink` | `globalThis.console` | *Sink* de consola personalizado para el `BrowserConsoleTransport` por defecto. |
| `passStructuredMeta` | `boolean` | `false` | Envía objetos `context` y `error` como argumentos adicionales a DevTools. |

#### Funciones

| Firma | Parámetros y valores por defecto | Retorno | Errores lanzados | Descripción |
| --- | --- | --- | --- | --- |
| `createAngularLogger(options?: AngularLoggerOptions): Logger` | `options = {}` | `Logger` | Ninguno | Crea o devuelve una instancia `Logger` segura para navegador adaptada a Angular. Orden de resolución: (1) si se pasa `options.instance`, la devuelve tal cual; (2) si `options` no tiene claves propias (`Object.keys(options).length === 0`) y `isBrowserLoggerConfigured()` es `true`, devuelve el `browserLogger` compartido; (3) en caso contrario llama a `createBrowserLogger({ service: 'angular-app', ...options })`. |
| `provideCoLogger(options?: AngularLoggerOptions): readonly [AngularValueProvider<Logger>]` | `options = {}` | `readonly [AngularValueProvider<Logger>]` | Ninguno | Llama a `createAngularLogger(options)` y devuelve una tupla de solo lectura `[{ provide: CO_LOGGER_TOKEN, useValue: logger }]` lista para el arreglo `providers` de Angular. |

> **Comportamiento sutil entre `options.instance` y `{}`:** Si pasa `{ instance: undefined }`, `Object.keys(options).length` vale `1` (no `0`), por lo que `createAngularLogger` omitirá la reutilización del `browserLogger` global y creará un logger nuevo con `service: 'angular-app'`. Omita la propiedad por completo cuando desee reutilizar el `browserLogger` ya configurado.

---

### Re-exportaciones desde `@co-company/logger/browser`

#### Fachadas *singleton* y funciones de configuración

| Símbolo | Tipo | Firma / Tipo | Descripción |
| --- | --- | --- | --- |
| `browserLogger` | `const` | `Logger` | Proxy global estable del logger de navegador que delega en `getDefaultBrowserLogger()`. |
| `logger` | `const` | `Logger` | Alias de `browserLogger`. |
| `createBrowserLogger` | `function` | `(config?: BrowserLoggerConfig) => Logger` | Crea una instancia aislada del logger para navegador. |
| `configureDefaultBrowserLogger` | `function` | `(config: BrowserLoggerConfig \| Logger) => Logger` | Configura o reemplaza la instancia compartida del logger de navegador y la marca como configurada (`isBrowserLoggerConfigured() === true`). |
| `configureBrowserLogger` | `const` | Alias de `configureDefaultBrowserLogger` | Alias de conveniencia. |
| `getDefaultBrowserLogger` | `function` | `() => Logger` | Devuelve la instancia compartida; si aún no está configurada, la inicializa con `{ level: 'warn' }`. |
| `getBrowserLogger` | `const` | Alias de `getDefaultBrowserLogger` | Alias de conveniencia. |
| `isBrowserLoggerConfigured` | `function` | `() => boolean` | Devuelve `true` si se llamó a `configureBrowserLogger` / `configureDefaultBrowserLogger` desde el inicio o el último reinicio. |
| `resetDefaultBrowserLogger` | `function` | `() => void` | Limpia la instancia compartida y restablece `isBrowserLoggerConfigured()` a `false` (útil en pruebas). |
| `resetBrowserLogger` | `const` | Alias de `resetDefaultBrowserLogger` | Alias de conveniencia. |
| `silenceDefaultBrowserLogger` | `function` | `() => void` | Llama inmediatamente a `getDefaultBrowserLogger().silence()`. |
| `silenceBrowserLogger` | `const` | Alias de `silenceDefaultBrowserLogger` | Alias de conveniencia. |
| `createLogInterceptor` | `function` | `(onLog: (record: LogRecord) => LogRecord \| false \| void, options?: CustomLogInterceptorOptions) => LogInterceptor` | Fábrica auxiliar para crear objetos `LogInterceptor` tipados con `name` y `match` opcionales. |

#### Transportes

| Clase | Opciones de constructor y valores por defecto | Descripción |
| --- | --- | --- |
| `BrowserConsoleTransport` | `name = 'browser-console'`, `minLevel?`, `format?`, `passStructuredMeta = false`, `sink = globalThis.console` | Dirige `trace`/`debug` a `sink.debug`, `info` a `sink.info`, `warn` a `sink.warn` y `error`/`fatal` a `sink.error` (con respaldo a `sink.log`). |
| `CallbackTransport` | `onLog` (requerida), `name = 'callback'`, `minLevel?`, `format?`, `onFlush?`, `onClose?` | Reenvía registros a colectores externos de observabilidad (Sentry, Datadog, Loki, OpenTelemetry, `sendBeacon`, endpoints HTTP). |
| `MemoryTransport` | `name = 'memory'`, `minLevel?`, `format?`, `maxEntries = 1000` | Búfer circular en memoria que expone `.entries`, `.records`, `.lines` y `.clear()`. Ideal para pruebas unitarias y paneles de diagnóstico. |

#### Tipos re-exportados

| Tipo | Clase | Resumen de definición |
| --- | --- | --- |
| `BrowserLoggerConfig` | `type` | `Omit<LoggerConfig, 'includeHostMetadata'> & { readonly sink?: BrowserConsoleSink; readonly passStructuredMeta?: boolean }` |
| `LogInterceptor` | `interface` | `{ readonly name?: string; readonly match?: LogInterceptorMatcher; onLog(record: LogRecord): LogRecord \| false \| void }` |
| `LogInterceptorDisposer` | `type` | `() => void` |
| `LogInterceptorMatcher` | `type` | `readonly LogLevel[] \| { readonly levels?: readonly LogLevel[]; readonly modules?: readonly string[]; readonly services?: readonly string[] } \| ((record: LogRecord) => boolean)` |
| `Logger` | `interface` | Contrato completo del logger (`level`, `service`, `module`, `environment`, `isLevelEnabled`, `setLevel`, `setTransports`, `silence`, `use`, `removeInterceptor`, `getInterceptors`, `trace`, `debug`, `info`, `warn`, `error`, `fatal`, `child`, `flush`, `close`). |

---

## Ejemplos de uso

### 1. Inicio rápido — Arranque *standalone* en Angular e `inject()`

```ts
// main.ts
import { bootstrapApplication } from '@angular/platform-browser';
import { provideCoLogger } from '@co-company/logger/angular';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, {
  providers: [
    ...provideCoLogger({
      project: 'customer-portal',
      service: 'web-app',
      version: '3.4.0',
      environment: 'production',
      level: 'info',
      format: 'json',
      passStructuredMeta: false,
    }),
  ],
}).catch((err: unknown) => {
  console.error('Fallo el arranque de Angular', err);
});
```

```ts
// billing.service.ts
import { Injectable, inject } from '@angular/core';
import { CO_LOGGER_TOKEN, type Logger } from '@co-company/logger/angular';

@Injectable({ providedIn: 'root' })
export class BillingService {
  private readonly log: Logger = inject(CO_LOGGER_TOKEN).child({ module: 'billing' });

  async submitPayment(invoiceId: string, amountCents: number): Promise<void> {
    const startedAt = Temporal.Now.instant();
    this.log.info('Enviando pago', { invoiceId, amountCents });

    try {
      // Ejecutar solicitud de pago...
      const elapsedMs = Number(Temporal.Now.instant().epochNanoseconds - startedAt.epochNanoseconds) / 1_000_000;
      this.log.info('Pago aceptado', { invoiceId, elapsedMs: Math.round(elapsedMs * 100) / 100 });
    } catch (err) {
      this.log.error('Fallo el pago', { invoiceId, err });
      throw err;
    }
  }
}
```

### 2. Reutilizar un logger global de navegador entre archivos

Configure una sola vez antes del arranque de Angular para que utilidades fuera de DI y servicios Angular compartan exactamente la misma instancia e interceptores.

```ts
// logger-setup.ts
import {
  CallbackTransport,
  configureBrowserLogger,
  createLogInterceptor,
} from '@co-company/logger/angular';

export function initAppLogger(): void {
  const telemetryTransport = new CallbackTransport({
    name: 'telemetry-beacon',
    minLevel: 'warn',
    onLog: (record, formatted) => {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        navigator.sendBeacon('/api/client-logs', formatted);
      }
      void record;
    },
  });

  const dropNoisyHeartbeat = createLogInterceptor(
    (record) => (record.message.includes('heartbeat') ? false : undefined),
    { name: 'drop-heartbeat', match: ['debug', 'info'] },
  );

  configureBrowserLogger({
    project: 'workspace-ui',
    service: 'angular-shell',
    environment: 'staging',
    level: 'debug',
    transports: [telemetryTransport],
    interceptors: [dropNoisyHeartbeat],
  });
}
```

```ts
// app.config.ts
import type { ApplicationConfig } from '@angular/core';
import { provideCoLogger } from '@co-company/logger/angular';
import { initAppLogger } from './logger-setup';

initAppLogger();

export const appConfig: ApplicationConfig = {
  providers: [
    // Al llamarse sin argumentos reutiliza automáticamente el browserLogger configurado
    ...provideCoLogger(),
  ],
};
```

### 3. Pasar una instancia `Logger` existente y manejo personalizado de errores

```ts
import {
  BrowserConsoleTransport,
  createAngularLogger,
  createBrowserLogger,
  provideCoLogger,
} from '@co-company/logger/angular';

const customInstance = createBrowserLogger({
  service: 'checkout-mfe',
  environment: 'development',
  level: 'debug',
  passStructuredMeta: true,
  timestamp: (instant: Temporal.Instant) =>
    instant.toZonedDateTimeISO('America/Bogota').toPlainTime().toString({ fractionalSecondDigits: 3 }),
  transports: [new BrowserConsoleTransport({ passStructuredMeta: true })],
  onTransportError: (error, transportName) => {
    // Maneje fallos de transporte sin interrumpir la aplicación Angular
    globalThis.console?.warn(`El transporte "${transportName}" falló`, error);
  },
});

// createAngularLogger devuelve customInstance sin modificar cuando se define options.instance
export const checkoutLogger = createAngularLogger({ instance: customInstance });

export const checkoutProviders = provideCoLogger({ instance: checkoutLogger });
```

### 4. Pruebas unitarias con `MemoryTransport` y `resetBrowserLogger()`

```ts
import { afterEach, describe, expect, it } from 'vitest';
import {
  CO_LOGGER_TOKEN,
  MemoryTransport,
  createBrowserLogger,
  provideCoLogger,
  resetBrowserLogger,
  silenceBrowserLogger,
} from '@co-company/logger/angular';

describe('OrderService logging', () => {
  afterEach(() => {
    resetBrowserLogger();
  });

  it('captura registros estructurados en memoria sin tocar la consola', () => {
    const memory = new MemoryTransport({ maxEntries: 50 });
    const testLogger = createBrowserLogger({
      service: 'order-spec',
      environment: 'test',
      level: 'info',
      clock: () => Temporal.Instant.from('2026-12-31T18:00:00Z'),
      transports: [memory],
    });

    const [provider] = provideCoLogger({ instance: testLogger });
    expect(provider.provide).toBe(CO_LOGGER_TOKEN);

    provider.useValue.info('Pedido encolado', { orderId: 'ord_42' });

    expect(memory.records).toHaveLength(1);
    expect(memory.records[0]?.message).toBe('Pedido encolado');
    expect(memory.records[0]?.timestamp.toString()).toBe('2026-12-31T18:00:00Z');
  });

  it('silencia el logger compartido de forma limpia', () => {
    silenceBrowserLogger();
  });
});
```

### 5. Notas de compatibilidad con SSR y *zoneless*

- **Angular sin Zone.js (`provideZonelessChangeDetection()`):** `@co-company/logger/angular` nunca programa temporizadores, promesas ni tareas de `Zone.js`; todas las llamadas de registro son síncronas salvo que un `CallbackTransport` personalizado realice trabajo asíncrono.
- **Angular SSR / hidratación:** No se importa ningún módulo `node:*` ni se accede a globales del DOM al cargar el módulo. `BrowserConsoleTransport` usa `globalThis.console` por defecto, disponible tanto en Node.js SSR como en navegadores. Proteja APIs exclusivas de navegador como `navigator.sendBeacon` dentro de callbacks personalizados de `CallbackTransport`.
- **Uso de `provideCoLogger` con `CO_LOGGER_TOKEN`:** Dado que `provideCoLogger` devuelve la tupla `readonly [AngularValueProvider<Logger>]`, expándala en `providers: [...provideCoLogger(...)]` (o pásela directamente en Angular `>=22`, que admite arreglos anidados de proveedores).

---

## Ver también

- [README del paquete](../../README.es.md)
- [Arquitectura](../ARCHITECTURE.es.md)
