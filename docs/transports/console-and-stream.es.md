> **Idioma:** [English](./console-and-stream.md) | **Español** · [README del paquete](../../README.es.md)

# Transportes de Consola y Stream (`ConsoleTransport` y `StreamTransport`)

```ts
import {
  ConsoleTransport,
  StreamTransport,
  type ConsoleTransportOptions,
  type StreamTransportOptions,
} from '@co-company/logger/transports';
```

> Ambas clases también se reexportan desde el punto de entrada raíz `@co-company/logger`.

## Descripción general y cuándo usarlos

`ConsoleTransport` y `StreamTransport` escriben líneas de log formateadas hacia flujos de texto o bytes en servicios Node.js y herramientas CLI:

| Transporte | Ideal para | Destino por defecto | `name` por defecto | Salto de línea final | Soporta `close()` |
| --- | --- | --- | --- | --- | --- |
| `ConsoleTransport` | Desarrollo local, captura de `stdout`/`stderr` en Docker/Kubernetes, herramientas CLI | `process.stdout` y `process.stderr` | `"console"` | Añade `\n` si falta | No |
| `StreamTransport` | Destinos `Writable` de `node:stream` personalizados (pipes, sockets, `PassThrough`, buffers de prueba, streams externos) | Requerido (`options.stream`) | `"stream"` | Añade `\n` si falta | Sí (cuando `closeStreamOnClose: true`) |

- **Usa `ConsoleTransport`** cuando necesites la separación estándar de salida de proceso (`error`/`fatal` en `stderr`, niveles inferiores en `stdout`) o inyectar mocks ligeros `{ write(chunk: string): unknown }` en pruebas.
- **Usa `StreamTransport`** cuando escribas hacia cualquier `Writable` de Node.js (o un objeto compatible) y desees cierre ordenado opcional mediante `await logger.close()`.
- **Entornos de navegador / Edge:** Ninguno de estos dos transportes se reexporta desde `@co-company/logger/browser`. Para salida en DevTools del navegador sin dependencias `node:*`, utiliza [`BrowserConsoleTransport`](./memory-callback-browser.es.md).

---

## Comportamiento en tiempo de ejecución y formateo

Cuando `CoLogger` despacha un `LogRecord` a cualquiera de estos transportes:

1. **Filtrado por nivel del transporte:** Si `transport.minLevel` está definido, los registros por debajo de esa severidad se omiten (`shouldLog(record.level, transport.minLevel)`).
2. **Formateo por transporte:** Si `transport.format` se omite (`undefined`), se usa el `defaultFormatter` configurado en el logger. Definir `"pretty"` o `"json"` selecciona el formateador integrado; pasar un objeto `LogFormatter` (`{ format(record) }`) lo utiliza directamente.
3. **Normalización de salto de línea:** Tanto `ConsoleTransport.write()` como `StreamTransport.write()` añaden `\n` si `formatted` no termina ya con `\n`.
4. **Manejo de errores:** Las excepciones lanzadas síncronamente por `write()` (o los rechazos de `StreamTransport.close()`) son capturadas por `CoLogger` y enviadas al callback `onTransportError(error, transportName)` del logger (que por defecto escribe una línea en `process.stderr`). Si invocas el transporte directamente fuera de `CoLogger`, esos errores se propagan de forma normal.

---

## Referencia de la API

### `ConsoleTransportOptions` (interface)

Objeto de configuración que se pasa a `new ConsoleTransport(options?)`.

| Opción | Tipo | Requerida | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"console"` | Identificador del transporte usado en los diagnósticos de `onTransportError`. |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Severidad mínima aceptada por este transporte. |
| `format` | `LogOutputFormat \| LogFormatter` | No | `undefined` | Formato de salida (`"pretty"`, `"json"` o un `LogFormatter` personalizado). Si se omite, usa el formateador por defecto del logger. |
| `stderrForErrors` | `boolean` | No | `true` | Cuando es `true`, `error` y `fatal` escriben en `stderr` mientras los niveles menores escriben en `stdout`. Cuando es `false`, todos los niveles escriben en `stdout`. |
| `stdout` | `{ write(chunk: string): unknown }` | No | `process.stdout` | Escritor personalizado para niveles no críticos (y para todos los niveles cuando `stderrForErrors` es `false`). |
| `stderr` | `{ write(chunk: string): unknown }` | No | `process.stderr` | Escritor personalizado para registros `error` y `fatal` cuando `stderrForErrors` es `true`. |

### `ConsoleTransport` (class)

Implementa `LogTransport`.

```ts
new ConsoleTransport(options?: ConsoleTransportOptions)
```

#### Propiedades

| Propiedad | Tipo | Solo lectura | Descripción |
| --- | --- | --- | --- |
| `name` | `string` | Sí | Nombre resuelto del transporte (`options.name ?? "console"`). |
| `minLevel` | `LogLevelWithSilent \| undefined` | Sí | Umbral de nivel opcional del transporte (solo se asigna cuando `options.minLevel !== undefined`). |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | Sí | Formato opcional del transporte (solo se asigna cuando `options.format !== undefined`). |

#### Métodos

| Método | Firma | Tipo de retorno | Descripción |
| --- | --- | --- | --- |
| `write` | `write(record: LogRecord, formatted: string): void` | `void` | Añade `\n` si falta y escribe en `this.stderr` cuando `stderrForErrors` es `true` y `record.level` es `"error"` o `"fatal"`; en caso contrario escribe en `this.stdout`. |

#### Errores lanzados / propagados

- `ConsoleTransport` no lanza errores propios. Cualquier error lanzado por `stdout.write(line)` o `stderr.write(line)` se propaga si se llama de forma aislada, o es capturado por `CoLogger` y enviado a `onTransportError(error, transport.name)`.
- En entornos donde `process` no exista, pasa escritores personalizados `stdout` y `stderr` para evitar un `ReferenceError` en el constructor.

---

### `StreamTransportOptions` (interface)

Objeto de configuración que se pasa a `new StreamTransport(options)`.

| Opción | Tipo | Requerida | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"stream"` | Identificador del transporte usado en los diagnósticos de `onTransportError`. |
| `stream` | `Pick<Writable, "write"> & Partial<Pick<Writable, "end" \| "once" \| "off" \| "destroyed" \| "writableEnded">>` | **Sí** | — | Stream `Writable` de Node.js o sumidero compatible. Solo `write` es obligatorio; `end`, `once`, `off`, `destroyed` y `writableEnded` se usan durante `close()`. |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Severidad mínima aceptada por este transporte. |
| `format` | `LogOutputFormat \| LogFormatter` | No | `undefined` | Formato de salida (`"pretty"`, `"json"` o un `LogFormatter` personalizado). Si se omite, usa el formateador por defecto del logger. |
| `closeStreamOnClose` | `boolean` | No | `false` | Cuando es `true`, `close()` finaliza el stream subyacente y espera a que termine, se cierre o emita un error. |

### `StreamTransport` (class)

Implementa `LogTransport`. Utiliza solo una importación de tipo (`import type { Writable } from "node:stream"`), sin importaciones `node:*` en tiempo de ejecución.

```ts
new StreamTransport(options: StreamTransportOptions)
```

#### Propiedades

| Propiedad | Tipo | Solo lectura | Descripción |
| --- | --- | --- | --- |
| `name` | `string` | Sí | Nombre resuelto del transporte (`options.name ?? "stream"`). |
| `minLevel` | `LogLevelWithSilent \| undefined` | Sí | Umbral de nivel opcional del transporte (solo se asigna cuando `options.minLevel !== undefined`). |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | Sí | Formato opcional del transporte (solo se asigna cuando `options.format !== undefined`). |

#### Métodos

| Método | Firma | Tipo de retorno | Descripción |
| --- | --- | --- | --- |
| `write` | `write(_record: LogRecord, formatted: string): void` | `void` | Añade `\n` si falta y llama a `this.stream.write(line)`. Ignora los metadatos de `record`. |
| `close` | `async close(): Promise<void>` | `Promise<void>` | No hace nada si `closeStreamOnClose` es `false`, `stream.end` no es una función, `stream.destroyed` es verdadero o `stream.writableEnded` es verdadero. En caso contrario registra listeners `once("error")` y `once("close")` (si existen), llama a `stream.end(() => finish())`, limpia los listeners al resolverse o rechazarse por primera vez y finaliza exactamente una vez. |

#### Errores lanzados / propagados

- `write()` propaga cualquier error síncrono lanzado por `stream.write(line)` (capturado por `CoLogger` mediante `onTransportError`).
- `close()` se rechaza si el stream emite un evento `"error"` antes de cerrarse o terminar, o si `stream.end(...)` lanza síncronamente (`CoLogger` lo captura mediante `Promise.allSettled` y lo envía a `onTransportError`).

> **Nota:** `StreamTransport` no implementa `flush()` ni aplica almacenamiento en buffer para contrapresión (*backpressure*). Si el `Writable` subyacente devuelve `false` desde `write()`, el manejo de contrapresión queda bajo responsabilidad del stream o del consumidor.

---

## Ejemplos

### 1. Inicio rápido — Separar `stdout` y `stderr` en producción

```ts
import { createLogger } from '@co-company/logger';
import { ConsoleTransport } from '@co-company/logger/transports';

const log = createLogger({
  service: 'orders-api',
  environment: 'production',
  level: 'info',
  transports: [
    new ConsoleTransport({
      format: 'json',
      // Por defecto es true: `error` y `fatal` van a process.stderr y los niveles menores a process.stdout
      stderrForErrors: true,
    }),
  ],
});

log.info('Orden aceptada', {
  orderId: 'ord_9012',
  receivedAt: Temporal.Now.instant().toString(),
});

log.error('Falló la autorización de pago', {
  orderId: 'ord_9012',
  gatewayCode: 'insufficient_funds',
});
```

### 2. Salida dual — Logs legibles en consola y errores JSON en un stream

Envía todos los logs `info+` legibles a `stdout` mientras replica simultáneamente los registros `error` y `fatal` como JSON estructurado hacia un stream con cierre ordenado:

```ts
import { createWriteStream } from 'node:fs';
import { createLogger } from '@co-company/logger';
import { ConsoleTransport, StreamTransport } from '@co-company/logger/transports';

const errorFileStream = createWriteStream('./logs/orders-errors.ndjson', { flags: 'a' });

const log = createLogger({
  service: 'orders-api',
  level: 'debug',
  transports: [
    new ConsoleTransport({
      name: 'dev-stdout',
      format: 'pretty',
      stderrForErrors: false, // mantiene toda la salida de desarrollo unificada en stdout
    }),
    new StreamTransport({
      name: 'error-ndjson-stream',
      stream: errorFileStream,
      minLevel: 'error',
      format: 'json',
      closeStreamOnClose: true,
    }),
  ],
});

log.debug('Acierto en caché', { key: 'pricing:us-east' });
log.error(new Error('Tiempo de espera agotado'), 'Falló la consulta de inventario');

// Cierra `errorFileStream` ordenadamente porque `closeStreamOnClose` es true
process.once('SIGTERM', async () => {
  await log.close();
});
```

### 3. `LogFormatter` personalizado y manejo de errores del stream

Define un `LogFormatter` personalizado y captura fallos de escritura o cierre mediante `onTransportError`:

```ts
import { PassThrough } from 'node:stream';
import { createLogger, type LogFormatter } from '@co-company/logger';
import { StreamTransport } from '@co-company/logger/transports';

const compactFormatter: LogFormatter = {
  format(record) {
    const ts = record.timestamp.toZonedDateTimeISO('UTC').toPlainTime().toString({
      smallestUnit: 'second',
    });
    return `[${ts}] ${record.severity} ${record.module ?? 'app'}: ${record.message}`;
  },
};

const sink = new PassThrough();
const failures: Array<{ transport: string; message: string }> = [];

const log = createLogger({
  service: 'billing-worker',
  module: 'invoices',
  onTransportError(error, transportName) {
    failures.push({
      transport: transportName,
      message: error instanceof Error ? error.message : String(error),
    });
  },
  transports: [
    new StreamTransport({
      name: 'audit-pipe',
      stream: sink,
      format: compactFormatter,
      closeStreamOnClose: true,
    }),
  ],
});

sink.on('data', (chunk: Buffer) => {
  process.stdout.write(`PIPE -> ${chunk.toString('utf8')}`);
});

log.info('Lote iniciado', {
  billingDate: Temporal.Now.plainDateISO('UTC').toString(),
});

// Llamar a close() dos veces es seguro: la segunda ve `stream.writableEnded === true` y retorna de inmediato
await log.close();
await log.close();
```

### 4. Pruebas unitarias con escritores `stdout` / `stderr` inyectados

Evita sobrescribir globalmente `process.stdout` o `process.stderr` en pruebas pasando escritores personalizados:

```ts
import { createLogger } from '@co-company/logger';
import { ConsoleTransport } from '@co-company/logger/transports';

const stdoutChunks: string[] = [];
const stderrChunks: string[] = [];

const log = createLogger({
  service: 'auth-api',
  format: 'json',
  clock: () => Temporal.Instant.from('2026-12-31T18:00:00Z'),
  transports: [
    new ConsoleTransport({
      name: 'test-console',
      stdout: { write: (chunk) => stdoutChunks.push(chunk) },
      stderr: { write: (chunk) => stderrChunks.push(chunk) },
    }),
  ],
});

log.warn('El token está próximo a expirar', { userId: 'usr_42' });
log.fatal('Falta la clave de firma');

// stdoutChunks contiene 1 línea NDJSON terminada en "\n"
// stderrChunks contiene 1 línea NDJSON terminada en "\n"
```

---

## Ver también

- [`FileTransport` y `RotatingFileTransport`](./file.es.md) — escritura síncrona en archivos y rotación por tamaño
- [`MemoryTransport`, `CallbackTransport` y `BrowserConsoleTransport`](./memory-callback-browser.es.md) — captura en memoria para pruebas, sumideros externos y salida en DevTools del navegador
