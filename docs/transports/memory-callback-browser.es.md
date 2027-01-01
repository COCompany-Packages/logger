> **Idioma:** [English](./memory-callback-browser.md) | **Español** · [README del paquete](../../README.es.md)

# Transportes de Memoria, Callback y Consola de Navegador

```ts
import {
  MemoryTransport,
  CallbackTransport,
  BrowserConsoleTransport,
  type MemoryLogEntry,
  type MemoryTransportOptions,
  type CallbackTransportOptions,
  type BrowserConsoleSink,
  type BrowserConsoleTransportOptions,
} from '@co-company/logger/transports';
```

> Los tres transportes y sus tipos tienen **cero dependencias `node:*`** y también se reexportan desde `@co-company/logger` y `@co-company/logger/browser`.

## Descripción general y cuándo usarlos

| Transporte | Ideal para | `name` por defecto | Hooks de ciclo de vida | Entornos soportados |
| --- | --- | --- | --- | --- |
| `MemoryTransport` | Pruebas unitarias, aserciones sobre registros estructurados/líneas formateadas, buffers circulares de diagnóstico | `"memory"` | Ninguno | Node.js, navegador, SSR, Web Workers |
| `CallbackTransport` | Sumideros externos de observabilidad (Datadog, Grafana Loki, Sentry, OpenTelemetry, recolectores HTTP, colas) | `"callback"` | `flush()`, `close()` | Node.js, navegador, SSR, Web Workers |
| `BrowserConsoleTransport` | DevTools del navegador, Web Workers, aplicaciones Angular y salida segura para SSR | `"browser-console"` | Ninguno | Navegador, SSR, Web Workers, Node.js |

> A diferencia de `ConsoleTransport`, `StreamTransport` y `FileTransport`, ninguno de estos tres transportes añade un `\n` final a `formatted`.

---

## Referencia de la API

### `MemoryLogEntry` (interface)

Entrada individual almacenada dentro de `MemoryTransport`.

| Propiedad | Tipo | Solo lectura | Descripción |
| --- | --- | --- | --- |
| `record` | `LogRecord` | Sí | Registro estructurado después de la redacción, serialización e interceptores. |
| `formatted` | `string` | Sí | Cadena formateada producida por el formateador resuelto. |

### `MemoryTransportOptions` (interface)

Objeto de configuración que se pasa a `new MemoryTransport(options?)`.

| Opción | Tipo | Requerida | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"memory"` | Identificador del transporte usado en los diagnósticos de `onTransportError`. |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Severidad mínima aceptada por este transporte. |
| `format` | `LogOutputFormat \| LogFormatter` | No | `undefined` | Formato de salida (`"pretty"`, `"json"` o un `LogFormatter` personalizado). Si se omite, usa el formateador por defecto del logger. |
| `maxEntries` | `number` | No | `1000` | Número máximo de entradas conservadas (expulsión FIFO de las más antiguas). Debe ser finito; se normaliza con `Math.max(0, Math.floor(maxEntries))`. Valores no finitos o `undefined` vuelven a `1000`. Cuando es `0`, `write()` no hace nada. |

### `MemoryTransport` (class)

Transporte de buffer circular en memoria que implementa `LogTransport`.

```ts
new MemoryTransport(options?: MemoryTransportOptions)
```

#### Propiedades y getters

| Miembro | Tipo | Solo lectura | Descripción |
| --- | --- | --- | --- |
| `name` | `string` | Sí | Nombre resuelto del transporte (`options.name ?? "memory"`). |
| `minLevel` | `LogLevelWithSilent \| undefined` | Sí | Umbral de nivel opcional del transporte (solo se asigna cuando `options.minLevel !== undefined`). |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | Sí | Formato opcional del transporte (solo se asigna cuando `options.format !== undefined`). |
| `entries` (getter) | `readonly MemoryLogEntry[]` | Sí | Copia superficial (`[...this.buffer]`) de las entradas `{ record, formatted }` almacenadas. |
| `records` (getter) | `readonly LogRecord[]` | Sí | Nuevo arreglo mapeado con el `record` de cada entrada. |
| `lines` (getter) | `readonly string[]` | Sí | Nuevo arreglo mapeado con la cadena `formatted` de cada entrada. |

#### Métodos

| Método | Firma | Tipo de retorno | Descripción |
| --- | --- | --- | --- |
| `write` | `write(record: LogRecord, formatted: string): void` | `void` | Retorna de inmediato si `maxEntries === 0`. Descarta la entrada más antigua (`shift()`) mientras `buffer.length >= maxEntries` y luego añade `{ record, formatted }`. |
| `clear` | `clear(): void` | `void` | Vacía todas las entradas almacenadas (`buffer.length = 0`). |

#### Errores lanzados / propagados

- `MemoryTransport` no lanza errores durante su operación normal.

---

### `CallbackTransportOptions` (interface)

Objeto de configuración que se pasa a `new CallbackTransport(options)`.

| Opción | Tipo | Requerida | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"callback"` | Identificador del transporte usado en los diagnósticos de `onTransportError`. |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Severidad mínima aceptada por este transporte. |
| `format` | `LogOutputFormat \| LogFormatter` | No | `undefined` | Formato de salida (`"pretty"`, `"json"` o un `LogFormatter` personalizado). Si se omite, usa el formateador por defecto del logger. |
| `onLog` | `(record: LogRecord, formatted: string) => void` | **Sí** | — | Se invoca de forma síncrona por cada registro aceptado. |
| `onFlush` | `() => Promise<void> \| void` | No | `undefined` | Hook opcional esperado cuando se llama a `flush()`. |
| `onClose` | `() => Promise<void> \| void` | No | `undefined` | Hook opcional esperado cuando se llama a `close()`. |

### `CallbackTransport` (class)

Adaptador flexible que implementa `LogTransport` para integrar recolectores externos y flujos personalizados.

```ts
new CallbackTransport(options: CallbackTransportOptions)
```

#### Propiedades

| Propiedad | Tipo | Solo lectura | Descripción |
| --- | --- | --- | --- |
| `name` | `string` | Sí | Nombre resuelto del transporte (`options.name ?? "callback"`). |
| `minLevel` | `LogLevelWithSilent \| undefined` | Sí | Umbral de nivel opcional del transporte (solo se asigna cuando `options.minLevel !== undefined`). |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | Sí | Formato opcional del transporte (solo se asigna cuando `options.format !== undefined`). |

#### Métodos

| Método | Firma | Tipo de retorno | Descripción |
| --- | --- | --- | --- |
| `write` | `write(record: LogRecord, formatted: string): void` | `void` | Invoca `this.onLog(record, formatted)`. |
| `flush` | `async flush(): Promise<void>` | `Promise<void>` | Espera `await this.onFlush?.()`. |
| `close` | `async close(): Promise<void>` | `Promise<void>` | Espera `await this.onClose?.()`. Ten en cuenta que `CoLogger.close()` invoca `flush()` automáticamente antes de `close()`. |

#### Errores lanzados / propagados

- Las excepciones lanzadas por `onLog`, o los errores/rechazos de `onFlush` y `onClose`, se propagan cuando se llaman directamente, o son capturados por `CoLogger` y enviados a `onTransportError(error, transport.name)`.
- `onLog` se ejecuta de forma síncrona sin esperar promesas devueltas. Si realizas E/S asíncrona dentro de `onLog`, almacena o rastrea las promesas pendientes y espéralas en `onFlush`/`onClose` para evitar rechazos no controlados.

---

### `BrowserConsoleSink` (interface)

Interfaz mínima compatible con `console` que acepta `BrowserConsoleTransport`.

| Método | Firma | Requerido | Descripción |
| --- | --- | --- | --- |
| `debug` | `debug?(...args: unknown[]): void` | No | Usado para los niveles `trace` y `debug` (usa `log` como respaldo). |
| `info` | `info?(...args: unknown[]): void` | No | Usado para el nivel `info` (usa `log` como respaldo). |
| `warn` | `warn?(...args: unknown[]): void` | No | Usado para el nivel `warn` (usa `log` como respaldo). |
| `error` | `error?(...args: unknown[]): void` | No | Usado para los niveles `error` y `fatal` (usa `log` como respaldo). |
| `log` | `log?(...args: unknown[]): void` | No | Método de respaldo cuando el método específico del nivel no existe. |

### `BrowserConsoleTransportOptions` (interface)

Objeto de configuración que se pasa a `new BrowserConsoleTransport(options?)`.

| Opción | Tipo | Requerida | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"browser-console"` | Identificador del transporte usado en los diagnósticos de `onTransportError`. |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Severidad mínima aceptada por este transporte. |
| `format` | `LogOutputFormat \| LogFormatter` | No | `undefined` | Formato de salida (`"pretty"`, `"json"` o un `LogFormatter` personalizado). Si se omite, usa el formateador por defecto del logger. |
| `passStructuredMeta` | `boolean` | No | `false` | Cuando es `true`, pasa `record.context` (si está definido) y `record.error` (si está definido) como argumentos adicionales en DevTools para inspección interactiva. |
| `sink` | `BrowserConsoleSink` | No | `globalThis.console` | Sumidero de consola personalizado. |

### `BrowserConsoleTransport` (class)

Transporte de consola compatible con navegadores y DevTools que implementa `LogTransport` sin dependencias `node:*`.

```ts
new BrowserConsoleTransport(options?: BrowserConsoleTransportOptions)
```

#### Propiedades

| Propiedad | Tipo | Solo lectura | Descripción |
| --- | --- | --- | --- |
| `name` | `string` | Sí | Nombre resuelto del transporte (`options.name ?? "browser-console"`). |
| `minLevel` | `LogLevelWithSilent \| undefined` | Sí | Umbral de nivel opcional del transporte (solo se asigna cuando `options.minLevel !== undefined`). |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | Sí | Formato opcional del transporte (solo se asigna cuando `options.format !== undefined`). |

#### Mapeo de nivel a método

| `record.level` | Método principal | Método de respaldo |
| --- | --- | --- |
| `"trace"`, `"debug"` | `sink.debug` | `sink.log` |
| `"info"` | `sink.info` | `sink.log` |
| `"warn"` | `sink.warn` | `sink.log` |
| `"error"`, `"fatal"` | `sink.error` | `sink.log` |

Los métodos se invocan mediante `fn?.call(this.sink, formatted, ...extra)` para preservar el enlace de `this` en los objetos nativos `console` del navegador. Si ni el método principal ni `log` están definidos, la llamada no realiza ninguna acción.

#### Métodos

| Método | Firma | Tipo de retorno | Descripción |
| --- | --- | --- | --- |
| `write` | `write(record: LogRecord, formatted: string): void` | `void` | Recoge opcionalmente `record.context` y `record.error` (en ese orden) cuando `passStructuredMeta` es `true`, selecciona el método correspondiente (con respaldo a `sink.log`) y lo invoca con `(formatted, ...extra)`. |

#### Errores lanzados / propagados

- `BrowserConsoleTransport` no lanza errores propios. Cualquier error lanzado por un `sink` personalizado se propaga si se llama de forma aislada, o es capturado por `CoLogger` y enviado a `onTransportError(error, transport.name)`. (En `@co-company/logger/browser`, el `onTransportError` por defecto es `() => undefined`.)

---

## Ejemplos

### 1. Inicio rápido — Aserciones en pruebas unitarias con `MemoryTransport`

```ts
import assert from 'node:assert/strict';
import { createLogger } from '@co-company/logger';
import { MemoryTransport } from '@co-company/logger/transports';

const memory = new MemoryTransport({
  maxEntries: 50,
  format: 'json',
});

const log = createLogger({
  service: 'checkout-service',
  level: 'debug',
  clock: () => Temporal.Instant.from('2026-12-31T18:00:00Z'),
  transports: [memory],
});

log.info('Carrito validado', { itemCount: 3 });
log.warn('Cupón expirado', { code: 'WINTER26' });

assert.equal(memory.entries.length, 2);
assert.equal(memory.records[1]?.level, 'warn');
assert.equal(memory.records[1]?.context?.code, 'WINTER26');
assert.ok(memory.lines[0]?.includes('"Carrito validado"'));

memory.clear();
assert.equal(memory.entries.length, 0);
```

### 2. Recolector HTTP por lotes con `CallbackTransport`

Almacena los registros síncronamente en `onLog`, envíalos al alcanzar el umbral o durante `flush()`, y limpia los recursos al ejecutar `close()`:

```ts
import { createLogger, type LogRecord } from '@co-company/logger';
import { CallbackTransport } from '@co-company/logger/transports';

const batch: LogRecord[] = [];
let inFlight: Promise<void> = Promise.resolve();

async function sendBatch(records: LogRecord[]): Promise<void> {
  if (records.length === 0) return;
  await fetch('https://telemetry.example.com/v1/logs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      sentAt: Temporal.Now.instant().toString(),
      records: records.map((r) => ({ ...r, timestamp: r.timestamp.toString() })),
    }),
  });
}

const log = createLogger({
  service: 'notifications-api',
  onTransportError(err, name) {
    process.stderr.write(`Error en transporte ${name}: ${err instanceof Error ? err.message : String(err)}\n`);
  },
  transports: [
    new CallbackTransport({
      name: 'http-batch-collector',
      minLevel: 'info',
      onLog(record) {
        batch.push(record);
        if (batch.length >= 25) {
          const payload = batch.splice(0, batch.length);
          inFlight = inFlight.then(() => sendBatch(payload)).catch(() => undefined);
        }
      },
      async onFlush() {
        await inFlight;
        const payload = batch.splice(0, batch.length);
        await sendBatch(payload);
      },
      async onClose() {
        // CoLogger.close() ya ejecuta flush() antes de close()
        batch.length = 0;
      },
    }),
  ],
});

log.info('Correo encolado', { template: 'welcome-v3' });
await log.flush();
await log.close();
```

### 3. Logging para navegador / SSR con `BrowserConsoleTransport`

Usa `@co-company/logger/browser` (o `@co-company/logger/transports`) con `passStructuredMeta: true` para mantener objetos inspeccionables en DevTools, junto a un `MemoryTransport` acotado para reportes de errores dentro de la app:

```ts
import { createBrowserLogger } from '@co-company/logger/browser';
import {
  BrowserConsoleTransport,
  MemoryTransport,
} from '@co-company/logger/transports';

const recentDiagnostics = new MemoryTransport({
  name: 'bug-report-ring',
  maxEntries: 200,
  format: 'json',
});

export const webLogger = createBrowserLogger({
  service: 'customer-portal',
  environment: 'production',
  level: 'info',
  transports: [
    new BrowserConsoleTransport({
      minLevel: 'warn',
      passStructuredMeta: true, // pasa `context` y `error` como argumentos adicionales en DevTools
    }),
    recentDiagnostics,
  ],
});

webLogger.info('Sesión reanudada', {
  resumedAt: Temporal.Now.instant().toString(),
});
webLogger.error(new Error('No se pudieron cargar las preferencias'), 'Falló la sincronización');

// Más tarde, al enviar un ticket de soporte, adjunta `recentDiagnostics.lines`
```

### 4. `BrowserConsoleSink` mínimo con respaldo a `log()`

Comprueba cómo `BrowserConsoleTransport` recurre a `sink.log` cuando faltan métodos específicos por nivel:

```ts
import { createBrowserLogger } from '@co-company/logger/browser';
import {
  BrowserConsoleTransport,
  type BrowserConsoleSink,
} from '@co-company/logger/transports';

const captured: unknown[][] = [];
const minimalSink: BrowserConsoleSink = {
  log(...args: unknown[]) {
    captured.push(args);
  },
};

const log = createBrowserLogger({
  service: 'worker-script',
  level: 'debug',
  transports: [
    new BrowserConsoleTransport({
      sink: minimalSink,
      passStructuredMeta: true,
    }),
  ],
});

log.debug('Worker inicializado', { thread: 'bg-1' });
log.fatal('Estado irrecuperable');
// Ambas llamadas usan `minimalSink.log` porque `debug` y `error` están omitidos
```

---

## Ver también

- [`ConsoleTransport` y `StreamTransport`](./console-and-stream.es.md) — `stdout`/`stderr` en Node.js y streams `Writable` personalizados
- [`FileTransport` y `RotatingFileTransport`](./file.es.md) — escritura síncrona en archivos y rotación por tamaño
