> **Idioma:** [English](./formatters-and-serialization.md) | **Español** · [README del paquete](../../README.es.md)

# Formateadores y serialización segura

```ts
import {
    createJsonFormatter,
    createPrettyFormatter,
    resolveColorsEnabled,
    resolveSerializationOptions,
    safeJsonStringify,
    serializeError,
    serializeValue,
    type JsonFormatterOptions,
    type PrettyFormatterOptions,
    type ResolvedSerializationOptions,
} from '@co-company/logger';
```

## Descripción general

Este subsistema transforma objetos `LogRecord` estructurados en salida JSON legible por máquinas (`src/formatters/json.ts`) o en salida legible para terminal (`src/formatters/pretty.ts`), y provee serialización acotada, segura ante referencias circulares y consciente de redacción para valores y errores (`src/serialization/serializer.ts`).

### Cuándo usar cada API

| Caso de uso | API recomendada |
| --- | --- |
| Logs estructurados para ELK/Datadog/stdout, GCP Cloud Logging u OpenTelemetry | `createJsonFormatter({ preset: 'standard' \| 'gcp' \| 'otel' })` |
| Salida legible en terminal de desarrollo con colores ANSI opcionales | `createPrettyFormatter({ colors, shortIds, showService, showTimestamp })` |
| Detectar si los colores ANSI deben habilitarse en el entorno actual | `resolveColorsEnabled(mode, env?)` |
| Serializar valores o errores arbitrarios con límites de profundidad y redacción | `resolveSerializationOptions`, `serializeValue`, `serializeError` |
| Convertir a JSON payloads que pueden tener referencias circulares o `BigInt` | `safeJsonStringify(value, space?)` |

---

## Referencia de API

### Formateador JSON (`src/formatters/json.ts`)

#### `JsonFormatterOptions`

| Opción | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `preset` | `JsonSchemaPreset` (`"standard" \| "gcp" \| "otel"`) | `"standard"` | Esquema JSON de salida. |
| `space` | `number` | `undefined` | Indentación opcional pasada a `safeJsonStringify(payload, space)`. |

#### `createJsonFormatter`

```ts
createJsonFormatter(options?: JsonFormatterOptions): LogFormatter
```

`options = {}` por defecto. Retorna un `LogFormatter` cuyo método `format(record)` construye el objeto según el preset y lo serializa con `safeJsonStringify(payload, space)`.

#### Esquema de salida por preset

| Preset | Campos siempre presentes | Campos condicionales / mapeados |
| --- | --- | --- |
| `"standard"` | `level`, `levelValue`, `message`, `environment` | `timestamp` (cuando `formattedTimestamp !== undefined`), `project`, `service`, `module`, `version`, `pid`, `hostname`, `correlationId`, `requestId`, `traceId`, `spanId`, `tenantId`, `userId`, `context` (si no está vacío), `error` |
| `"gcp"` | `severity`, `message`, `time` (`formattedTimestamp ?? timestamp.toString()`), `level`, `environment` | `project`, `service`, `module`, `version`, `correlationId`, `requestId`, `tenantId`, `userId`, `logging.googleapis.com/trace` (desde `traceId`), `logging.googleapis.com/spanId` (desde `spanId`), `context` (si no está vacío), `error`, `stack_trace` (desde `error.stack`) |
| `"otel"` | `Timestamp` (`timestamp.epochNanoseconds.toString()`), `ObservedTimestamp` (`formattedTimestamp ?? timestamp.toString()`), `SeverityText` (`level.toUpperCase()`), `SeverityNumber` (`OTEL_SEVERITY_NUMBERS[level]`), `Body` (`message`), `Resource`, `Attributes` | `TraceId`, `SpanId`. `Resource` incluye `deployment.environment`, más `service.name`, `service.version`, `service.namespace` (`project`), `host.name`, `process.pid` si están presentes. `Attributes` parte de `record.context` y agrega opcionalmente `code.module`, `correlation.id`, `request.id`, `tenant.id`, `enduser.id`, `exception.type`, `exception.message`, `exception.stacktrace`. |

---

### Formateador legible (`src/formatters/pretty.ts`)

#### `PrettyFormatterOptions`

| Opción | Tipo | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `colors` | `ColorMode` (`boolean \| "auto"`) | `undefined` (autodetección) | Se pasa a `resolveColorsEnabled(options.colors)` una vez al crear el formateador. |
| `shortIds` | `boolean` | `true` | Acorta los IDs de contexto con longitud `> 10` a sus primeros 8 caracteres. |
| `showService` | `boolean` | `true` | Muestra `[service:module]` (o `[service]` / `[module]`) cuando alguno está definido. |
| `showTimestamp` | `boolean` | `true` | Muestra `record.formattedTimestamp` cuando está definido. |

#### `resolveColorsEnabled`

```ts
resolveColorsEnabled(
    mode: ColorMode | undefined,
    env?: Record<string, string | undefined>,
): boolean
```

`env = typeof process !== "undefined" ? process.env : {}` por defecto. Orden de resolución:

1. Si `typeof mode === "boolean"`, retorna `mode`.
2. Si `env.NO_COLOR !== undefined && env.NO_COLOR !== ""`, retorna `false`.
3. Si `env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== "0" && env.FORCE_COLOR.toLowerCase() !== "false"`, retorna `true`.
4. Si `env.CI` es verdadero y distinto de `"0"` y `"false"` (sin distinción de mayúsculas), retorna `false`.
5. De lo contrario retorna `typeof process !== "undefined" ? Boolean(process.stdout?.isTTY) : false`.

#### `createPrettyFormatter`

```ts
createPrettyFormatter(options?: PrettyFormatterOptions): LogFormatter
```

`options = {}` por defecto. Formatea un `LogRecord` como una línea de encabezado seguida de bloques opcionales de contexto anidado y error:

- **Etiquetas de nivel:** `TRACE` (gris), `DEBUG` (cian), `INFO ` (verde, espacio final), `WARN ` (amarillo, espacio final), `ERROR` (rojo brillante), `FATAL` (blanco negrita sobre fondo rojo). En negrita cuando los colores están activos.
- **Etiqueta de alcance:** `[service:module]` (azul) si `showService` es `true` y al menos uno existe.
- **Insignias de contexto:** Lista entre corchetes en magenta `[...]` con `req:` (`correlationId`, si no `requestId`), `trace:` (`traceId`), `tenant:` (`tenantId`), `user:` (`userId`). Acortados a 8 caracteres si `shortIds` es `true` y miden `> 10`.
- **Contexto en línea vs anidado:** Los valores primitivos o `null` se imprimen en línea tras `|` como `clave=valor` (las cadenas con espacios se entrecomillan con `JSON.stringify`; `statusCode` numérico se colorea rojo brillante `>= 500`, amarillo `>= 400`, cian `>= 300`, verde en el resto). Los objetos/arrays se imprimen en líneas indentadas usando `safeJsonStringify(value, 2)`.
- **Bloque de error:** Indentado 4 espacios. Imprime `error.stack` línea a línea si existe, o `name: message (code=..., statusCode=...)`. Agrega `details:` (JSON indentado) y bloques recursivos `Caused by:` cuando corresponden.

---

### Serialización (`src/serialization/serializer.ts`)

#### Límites por defecto

| Constante de límite | Valor por defecto |
| --- | --- |
| `maxDepth` | `6` |
| `maxArrayLength` | `50` |
| `maxStringLength` | `4096` (`stack` usa `maxStringLength * 2` = `8192`) |
| `maxErrorCauseDepth` | `4` |

#### `ResolvedSerializationOptions`

```ts
export interface ResolvedSerializationOptions {
    readonly maxDepth: number;
    readonly maxArrayLength: number;
    readonly maxStringLength: number;
    readonly includeStack: boolean | "errors-only";
    readonly maxErrorCauseDepth: number;
    readonly errorSerializer?: (error: Error) => SerializedError;
}
```

#### Funciones

| Función | Firma | Comportamiento |
| --- | --- | --- |
| `resolveSerializationOptions` | `(options: SerializationOptions \| undefined, defaultIncludeStack: boolean \| "errors-only") => ResolvedSerializationOptions` | Rellena los valores por defecto (`maxDepth: 6`, `maxArrayLength: 50`, `maxStringLength: 4096`, `includeStack: defaultIncludeStack`, `maxErrorCauseDepth: 4`) y conserva `errorSerializer` si se proporciona. |
| `serializeError` | `(error: Error, redactor: Redactor, options: ResolvedSerializationOptions, level: LogLevel, causeDepth?: number, seen?: WeakSet<object>) => SerializedError` | `causeDepth = 0` y `seen = new WeakSet()` por defecto. Usa `options.errorSerializer(error)` si existe. Detecta errores circulares (`{ name: error.name \|\| "Error", message: "[Circular Error]" }`). Extrae `code` (string/number), `statusCode` numérico finito (o `error.status`), stack trace si `includeStack` lo permite (`"errors-only"` solo en `"error"` y `"fatal"`), `cause` recursivo (mientras `causeDepth < maxErrorCauseDepth`), `AggregateError.errors` (limitado a `maxArrayLength`) y `error.details`. Sanea `message` y `stack` (`allowNewlines: true` para `stack`). |
| `serializeValue` | `(value: unknown, redactor: Redactor, options: ResolvedSerializationOptions, level: LogLevel, depth?: number, seen?: WeakSet<object>) => unknown` | `depth = 0` y `seen = new WeakSet()` por defecto. Soporta primitivos, tipos `Temporal`, `URL`, `RegExp`, `Buffer`, arrays tipados, `Error`, `Array`, `Map`, `Set` y objetos planos. Aplica `maxDepth`, `maxArrayLength`, `maxStringLength`, redacción y detección de ciclos. Usa `try { ... } finally { seen.delete(value); }` para permitir referencias compartidas no circulares. |
| `safeJsonStringify` | `(value: unknown, space?: number) => string` | Ejecuta `JSON.stringify(value, null, space)` (o sin `space` si es `undefined`). Si falla (p. ej. ciclos o `BigInt`), convierte mediante una función recursiva que reemplaza ciclos por `"[Circular]"`, `BigInt` por `"<n>n"` e invoca métodos `toJSON()` si existen antes de serializar. |

#### Manejo especial de tipos en `serializeValue`

| Tipo / condición de entrada | Salida serializada |
| --- | --- |
| `null`, `undefined`, `boolean` | Se devuelve tal cual (las propiedades de objeto con valor `undefined` se omiten). |
| `number` | Se devuelve tal cual si es finito; en caso contrario `String(value)` (`"NaN"`, `"Infinity"`, `"-Infinity"`). |
| `bigint` | `` `${value.toString()}n` `` |
| `string` | `redactor.sanitizeString(value)` y truncado con `...[truncated <N> chars]` si supera `maxStringLength`. |
| `symbol` | `value.toString()` |
| `function` | `` `[Function ${fn.name \|\| "anonymous"}]` `` |
| `Temporal.Instant`, `ZonedDateTime`, `PlainDate`, `PlainTime`, `PlainDateTime`, `Duration` | `value.toString()` |
| `[object Date]` heredado | Llama a `toJSON()` si devuelve string; si no, `String(value)`. |
| `URL` | `redactor.sanitizeUrl(value.toString())` |
| `RegExp` | `value.toString()` |
| `Buffer` | `"[Buffer <byteLength> bytes]"` |
| `ArrayBuffer.isView` (arrays tipados, `DataView`) | `"[<ConstructorName> <byteLength> bytes]"` |
| `Error` | Delega en `serializeError(...)`. |
| `depth >= options.maxDepth` | `"[Array(<length>)]"` para arrays, `"[MaxDepth]"` para otros objetos. |
| Referencia circular | `"[Circular]"` |
| `Array` que excede `maxArrayLength` | Elemento final `"...[<N> more items]"` |
| `Map` | Objeto plano; las claves pasan por `redactor.redactKeyValue`; se trunca con `__truncated: "<N> more entries"`. |
| `Set` | Array; se trunca con elemento final `"...[<N> more items]"`. |
| Objeto plano | Omite claves con `undefined`; evalúa las demás con `redactor.redactKeyValue` antes de recursar. |

---

## Ejemplos

### 1. Inicio rápido: alternar entre presets JSON `standard`, `gcp` y `otel`

```ts
import { createJsonFormatter, createLogger, type LogRecord } from '@co-company/logger';

const instant = Temporal.Instant.from('2026-12-31T18:14:07.250Z');

const sample: LogRecord = {
    timestamp: instant,
    formattedTimestamp: instant.toString(),
    level: 'info',
    levelValue: 30,
    severity: 'INFO',
    message: 'Pedido despachado',
    project: 'commerce',
    service: 'shipping-api',
    module: 'DispatchWorker',
    environment: 'production',
    traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
    spanId: '00f067aa0ba902b7',
    context: { orderId: 'ord-1024', carrier: 'DHL' },
};

const standard = createJsonFormatter({ preset: 'standard' });
const gcp = createJsonFormatter({ preset: 'gcp' });
const otel = createJsonFormatter({ preset: 'otel', space: 2 });

console.log(standard.format(sample));
console.log(gcp.format(sample));
console.log(otel.format(sample));

// Uso directo en createLogger
const gcpLogger = createLogger({
    service: 'shipping-api',
    format: gcp,
});
gcpLogger.info('Listo para despachar');
```

### 2. Configuración del formateador legible y detección de colores

```ts
import {
    createLogger,
    createPrettyFormatter,
    resolveColorsEnabled,
} from '@co-company/logger';

// Comprobar detección de colores en un entorno CI simulado
console.log(resolveColorsEnabled('auto', { CI: 'true' })); // false
console.log(resolveColorsEnabled('auto', { FORCE_COLOR: '1' })); // true
console.log(resolveColorsEnabled('auto', { NO_COLOR: '1', FORCE_COLOR: '1' })); // false
console.log(resolveColorsEnabled(true, { NO_COLOR: '1' })); // true (el booleano explícito prevalece)

const compactPretty = createPrettyFormatter({
    colors: 'auto',
    shortIds: true,
    showService: true,
    showTimestamp: false,
});

const devLog = createLogger({
    service: 'gateway',
    module: 'Proxy',
    format: compactPretty,
});

devLog.info('Respuesta HTTP', {
    method: 'POST',
    path: '/v1/orders',
    statusCode: 201,
    correlationId: '9f4b2c1a-7e3d-4a5b-8c9d-0e1f2a3b4c5d',
    payload: { items: 2, note: 'Artículo frágil' },
});
```

### 3. Serialización segura de `Temporal`, `BigInt`, ciclos y `AggregateError`

```ts
import {
    createRedactor,
    resolveSerializationOptions,
    safeJsonStringify,
    serializeError,
    serializeValue,
} from '@co-company/logger';

const redactor = createRedactor({ redactPiiEmails: true });
const options = resolveSerializationOptions(
    { maxDepth: 4, maxArrayLength: 10, maxStringLength: 200 },
    'errors-only',
);

const cyclic: Record<string, unknown> = {
    createdOn: Temporal.PlainDate.from('2026-12-31'),
    amountWei: 1_000_000_000_000_000_000n,
    endpoint: new URL('https://api.example.com/v1/stream?token=supersecret&region=us'),
    contact: 'alice@example.com',
};
cyclic.self = cyclic;

const safeObj = serializeValue(cyclic, redactor, options, 'info');
console.log(safeJsonStringify(safeObj, 2));

const aggregate = new AggregateError(
    [new Error('Base de datos principal inaccesible'), new Error('Timeout en réplica')],
    'Todos los nodos de base de datos fallaron',
);
const serializedErr = serializeError(aggregate, redactor, options, 'error');
console.log(safeJsonStringify(serializedErr, 2));
```

### 4. `errorSerializer` personalizado mediante `LoggerConfig`

```ts
import { createLogger, type SerializedError } from '@co-company/logger';

const customErrorLogger = createLogger({
    service: 'payments-api',
    serialization: {
        errorSerializer: (err): SerializedError => ({
            name: err.name,
            message: err.message,
            code: 'CUSTOM_APP_ERROR',
        }),
    },
});

customErrorLogger.error(new Error('Tarjeta rechazada'));
```
