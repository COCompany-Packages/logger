> **Idioma:** [English](./file.md) | **Español** · [README del paquete](../../README.es.md)

# Transportes de Archivo y Rotación (`FileTransport` y `RotatingFileTransport`)

```ts
import {
  FileTransport,
  RotatingFileTransport,
  type FileTransportOptions,
  type RotatingFileTransportOptions,
} from '@co-company/logger/transports';
```

> Ambas clases también se reexportan desde el punto de entrada raíz `@co-company/logger`.

## Descripción general y cuándo usarlos

`FileTransport` y `RotatingFileTransport` añaden líneas de log en UTF-8 directamente al disco utilizando las APIs síncronas de `node:fs`:

| Transporte | Ideal para | `name` por defecto | `format` por defecto | Rotación |
| --- | --- | --- | --- | --- |
| `FileTransport` | Scripts cortos, herramientas CLI, logs rotados externamente (ej. `logrotate`) | `"file"` | `"json"` | Ninguna |
| `RotatingFileTransport` | Servicios Node.js de larga ejecución que requieren rotación integrada por tamaño | `"rotating-file"` | `"json"` | `app.log` → `app.log.1` → `app.log.2` ... |

- **Usa `FileTransport`** cuando una herramienta externa gestione la retención de archivos o necesites escrituras síncronas directas sin lógica de rotación.
- **Usa `RotatingFileTransport`** cuando el propio servicio deba limitar el tamaño del archivo activo y conservar un número fijo de archivos históricos (`<filePath>.1` hasta `<filePath>.<maxFiles>`).
- **Solo Node.js:** Ambas clases importan `node:fs` (`appendFileSync`, `existsSync`, `mkdirSync`, `renameSync`, `statSync`, `unlinkSync`) y `node:path` (`dirname`), y `RotatingFileTransport` usa `Buffer.byteLength`. **No** son compatibles con navegadores y no se reexportan desde `@co-company/logger/browser`.

> **Nota de rendimiento y durabilidad:** Todas las operaciones de sistema de archivos son síncronas (`appendFileSync`, `statSync`, `renameSync`, `unlinkSync`, `mkdirSync`). Esto reduce la pérdida de líneas recientes ante cierres abruptos, pero en rutas críticas de muy alto rendimiento conviene considerar [`StreamTransport`](./console-and-stream.es.md) con un stream `Writable` asíncrono o un agente externo de recolección.

---

## Referencia de la API

### `FileTransportOptions` (interface)

Objeto de configuración que se pasa a `new FileTransport(options)`.

| Opción | Tipo | Requerida | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"file"` | Identificador del transporte usado en los diagnósticos de `onTransportError`. |
| `filePath` | `string` | **Sí** | — | Ruta del archivo destino (se añade contenido en UTF-8). |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Severidad mínima aceptada por este transporte. |
| `format` | `LogOutputFormat \| LogFormatter` | No | `"json"` | Formato de salida. A diferencia de `ConsoleTransport`, usa `"json"` por defecto aunque el logger esté en `"pretty"`. |
| `ensureDirectory` | `boolean` | No | `true` | Cuando es `true`, crea recursivamente los directorios padre faltantes (`mkdirSync(dir, { recursive: true })`) antes de cada escritura. |

### `FileTransport` (class)

Implementa `LogTransport`.

```ts
new FileTransport(options: FileTransportOptions)
```

#### Propiedades

| Propiedad | Tipo | Visibilidad / Solo lectura | Descripción |
| --- | --- | --- | --- |
| `name` | `string` | Pública, solo lectura | Nombre resuelto del transporte (`options.name ?? "file"`). |
| `minLevel` | `LogLevelWithSilent \| undefined` | Pública, solo lectura | Umbral de nivel opcional del transporte (solo se asigna cuando `options.minLevel !== undefined`). |
| `format` | `LogOutputFormat \| LogFormatter \| undefined` | Pública, solo lectura | Formato de salida (`options.format ?? "json"`). |
| `filePath` | `string` | Protegida, solo lectura | Ruta del archivo de log accesible desde subclases. |

#### Métodos

| Método | Firma | Visibilidad | Tipo de retorno | Descripción |
| --- | --- | --- | --- | --- |
| `prepareDirectory` | `protected prepareDirectory(): void` | Protegido | `void` | Si `ensureDirectory` es `true` y `dirname(this.filePath)` no existe, lo crea con `mkdirSync(dir, { recursive: true })`. |
| `write` | `write(_record: LogRecord, formatted: string): void` | Público | `void` | Llama a `prepareDirectory()`, añade `\n` si falta y escribe la línea con `appendFileSync(this.filePath, line, "utf8")`. |

#### Errores lanzados / propagados

- Los errores de sistema de archivos provenientes de `mkdirSync` o `appendFileSync` (por ejemplo `ENOENT` cuando `ensureDirectory: false` y falta el directorio padre, `EACCES`, `ENOSPC` o `EISDIR`) se propagan directamente si se invoca de forma aislada, o son capturados por `CoLogger` y enviados a `onTransportError(error, transport.name)`.

---

### `RotatingFileTransportOptions` (interface)

Extiende [`FileTransportOptions`](#filetransportoptions-interface).

| Opción | Tipo | Requerida | Por defecto | Descripción |
| --- | --- | --- | --- | --- |
| `name` | `string` | No | `"rotating-file"` | Identificador del transporte usado en los diagnósticos de `onTransportError`. |
| `filePath` | `string` | **Sí** | — | Ruta del archivo activo. Los archivos rotados usan `<filePath>.1`, `<filePath>.2`, …, `<filePath>.<maxFiles>`. |
| `minLevel` | `LogLevelWithSilent` | No | `undefined` | Severidad mínima aceptada por este transporte. |
| `format` | `LogOutputFormat \| LogFormatter` | No | `"json"` | Formato de salida heredado de `FileTransport`. |
| `ensureDirectory` | `boolean` | No | `true` | Asegura que los directorios padre existan antes de rotar/escribir. |
| `maxSizeBytes` | `number` | No | `10485760` (10 MiB) | Tamaño máximo del archivo en bytes antes de rotar. Debe ser finito y `> 0`; se trunca con `Math.floor()`. Valores inválidos (no finitos, `<= 0`, `undefined`) vuelven a `10 * 1024 * 1024`. |
| `maxFiles` | `number` | No | `5` | Cantidad de archivos rotados que se conservan. Debe ser finito; se normaliza con `Math.max(1, Math.floor(maxFiles))`. Valores no finitos o `undefined` vuelven a `5`. |

### `RotatingFileTransport` (class)

Extiende `FileTransport` e implementa rotación basada en tamaño.

```ts
new RotatingFileTransport(options: RotatingFileTransportOptions)
```

#### Algoritmo de rotación

En cada llamada a `write(_record, formatted)`:

1. Llama a `this.prepareDirectory()`.
2. Añade `\n` a `formatted` si falta.
3. Calcula `incomingBytes = Buffer.byteLength(line, "utf8")`.
4. Comprueba si `this.filePath` existe y lee `currentSize = statSync(this.filePath).size`.
5. Si `currentSize + incomingBytes > this.maxSizeBytes`:
   - Elimina `<filePath>.<maxFiles>` si existe (`unlinkSync`).
   - Desplaza los archivos existentes hacia arriba desde `i = maxFiles - 1` hasta `1`: renombra `<filePath>.<i>` → `<filePath>.<i + 1>` si existe (`renameSync`).
   - Renombra `<filePath>` → `<filePath>.1`.
6. Añade `line` a `<filePath>` mediante `appendFileSync(this.filePath, line, "utf8")`.

> **Caso límite:** Si `<filePath>` aún no existe cuando una única línea entrante supera `maxSizeBytes`, se omite la rotación y la línea se escribe en `<filePath>`. En la siguiente escritura, `currentSize + incomingBytes > maxSizeBytes` activará la rotación y moverá esa línea a `<filePath>.1`.

#### Métodos

| Método | Firma | Tipo de retorno | Descripción |
| --- | --- | --- | --- |
| `write` | `override write(_record: LogRecord, formatted: string): void` | `void` | Crea el directorio si es necesario, añade `\n` si falta, rota archivos si `currentSize + incomingBytes > maxSizeBytes` y luego añade los bytes UTF-8 a `filePath`. |

#### Errores lanzados / propagados

- Los errores de sistema de archivos de `mkdirSync`, `statSync`, `unlinkSync`, `renameSync` o `appendFileSync` (por ejemplo, permisos insuficientes, archivos bloqueados en Windows, directorio padre faltante con `ensureDirectory: false` o disco lleno) se propagan al usarse directamente, o son capturados por `CoLogger` y enviados a `onTransportError(error, transport.name)`.
- `RotatingFileTransport` no está diseñado para escrituras concurrentes desde múltiples procesos sobre el mismo archivo; dos procesos rotando a la vez pueden generar condiciones de carrera en `renameSync` / `unlinkSync`.

---

## Ejemplos

### 1. Inicio rápido — Añadir líneas JSON a un archivo

```ts
import { join } from 'node:path';
import { createLogger } from '@co-company/logger';
import { FileTransport } from '@co-company/logger/transports';

const log = createLogger({
  service: 'payments-api',
  level: 'info',
  transports: [
    new FileTransport({
      filePath: join(process.cwd(), 'logs', 'payments.ndjson'),
      // format usa 'json' y ensureDirectory usa true por defecto
    }),
  ],
});

log.info('Cobro liquidado', {
  chargeId: 'ch_8821',
  settledOn: Temporal.Now.plainDateISO('UTC').toString(),
});
```

### 2. Rotación por tamaño con límite de retención

Mantén el archivo activo limitado a 5 MiB y conserva hasta 7 archivos históricos (`app.log.1` hasta `app.log.7`):

```ts
import { join } from 'node:path';
import { createLogger } from '@co-company/logger';
import { ConsoleTransport, RotatingFileTransport } from '@co-company/logger/transports';

const log = createLogger({
  service: 'worker-sync',
  environment: 'production',
  level: 'info',
  transports: [
    new ConsoleTransport({ minLevel: 'warn', format: 'pretty' }),
    new RotatingFileTransport({
      name: 'sync-rotating-log',
      filePath: join('/var/log/co-company', 'worker-sync.log'),
      maxSizeBytes: 5 * 1024 * 1024, // 5 MiB
      maxFiles: 7,                   // conserva .1 .. .7
      format: 'json',
    }),
  ],
});

log.info('Ciclo de sincronización completado', {
  recordsProcessed: 420,
  completedAt: Temporal.Now.instant().toString(),
});
```

### 3. Modo estricto de directorios y manejo de errores de disco

Desactiva la creación automática de directorios y gestiona `ENOENT` o errores de permisos mediante `onTransportError`:

```ts
import { createLogger } from '@co-company/logger';
import { FileTransport } from '@co-company/logger/transports';

const log = createLogger({
  service: 'audit-cli',
  onTransportError(error, transportName) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'UNKNOWN';
    process.stderr.write(`Error al escribir mediante ${transportName} (${code})\n`);
  },
  transports: [
    new FileTransport({
      name: 'audit-file',
      filePath: '/non-existent-dir/audit.log',
      ensureDirectory: false,
      format: 'json',
    }),
  ],
});

log.warn('Anulación manual aplicada', {
  operatorId: 'op_19',
  timestamp: Temporal.Now.zonedDateTimeISO('UTC').toString(),
});
```

### 4. Subclasificar `FileTransport` para salida particionada por fecha

Dado que `filePath` y `prepareDirectory()` son `protected`, puedes extender `FileTransport` para personalizar la creación del archivo reutilizando sus utilidades base:

```ts
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { createLogger, type LogRecord } from '@co-company/logger';
import { FileTransport, type FileTransportOptions } from '@co-company/logger/transports';

class DailySnapshotFileTransport extends FileTransport {
  constructor(baseDir: string, options: Omit<FileTransportOptions, 'filePath'> = {}) {
    const today = Temporal.Now.plainDateISO('UTC').toString(); // ej. 2026-12-31
    super({
      ...options,
      name: options.name ?? 'daily-file',
      filePath: join(baseDir, `service-${today}.ndjson`),
    });
  }

  override write(_record: LogRecord, formatted: string): void {
    this.prepareDirectory();
    const line = formatted.endsWith('\n') ? formatted : `${formatted}\n`;
    appendFileSync(this.filePath, line, 'utf8');
  }
}

const log = createLogger({
  service: 'reports-job',
  transports: [new DailySnapshotFileTransport('./logs')],
});

log.info('Reporte diario generado');
```

---

## Ver también

- [`ConsoleTransport` y `StreamTransport`](./console-and-stream.es.md) — separación de `stdout`/`stderr` y streams `Writable` personalizados
- [`MemoryTransport`, `CallbackTransport` y `BrowserConsoleTransport`](./memory-callback-browser.es.md) — captura en memoria para pruebas, sumideros externos y salida en DevTools del navegador
