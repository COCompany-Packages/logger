# `src/formatters/` — Formateadores JSON y Pretty

Esta carpeta contiene los formateadores integrados que implementan `LogFormatter` para transformar un `LogRecord` en una cadena lista para escribirse en consola, archivos o sistemas de observabilidad:

- **`json.ts`**: formateador JSON estructurado con soporte para presets `standard`, `gcp` (Google Cloud Logging) y `otel` (OpenTelemetry Logs Data Model).
- **`pretty.ts`**: formateador legible para humanos orientado a desarrollo local, con soporte inteligente de colores ANSI, badges de servicio/contexto, valores escalares inline, bloques anidados y trazas de error formateadas.

---

## 1. `json.ts` — Formateador JSON estructurado

### `JsonFormatterOptions`

Opciones de configuración para `createJsonFormatter`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `preset` | `JsonSchemaPreset \| undefined` (`"standard" \| "gcp" \| "otel"`) | `"standard"` | Selecciona la estructura de campos del objeto JSON generado. |
| `space` | `number \| undefined` | `undefined` (compacto en una sola línea con `safeJsonStringify`) | Número de espacios de indentación para `JSON.stringify(payload, null, space)`. |

### `createJsonFormatter(options?)`

Crea un `LogFormatter` que serializa cada `LogRecord` a JSON según el preset elegido:

- **`"standard"`**: emite `timestamp` (si está definido), `level`, `levelValue`, `message`, `project`, `service`, `module`, `version`, `environment`, `pid`, `hostname`, `correlationId`, `requestId`, `traceId`, `spanId`, `tenantId`, `userId`, `context` y `error`.
- **`"gcp"`**: emite `severity` (`DEBUG`/`INFO`/`WARNING`/`ERROR`/`CRITICAL`), `message`, `time` (`formattedTimestamp` o ISO), `level`, `environment`, `logging.googleapis.com/trace`, `logging.googleapis.com/spanId`, `stack_trace` (cuando existe `error.stack`) más metadatos de servicio/contexto.
- **`"otel"`**: emite el esquema del OpenTelemetry Logs Data Model: `Timestamp` (`Number(record.timestamp.epochNanoseconds)`), `ObservedTimestamp`, `SeverityText`, `SeverityNumber` (`OTEL_SEVERITY_NUMBERS`), `Body`, `TraceId`, `SpanId`, `Resource` (`deployment.environment`, `service.name`, `service.version`, `service.namespace`, `host.name`, `process.pid`) y `Attributes` (`code.module`, `correlation.id`, `request.id`, `tenant.id`, `enduser.id`, `exception.type`, `exception.message`, `exception.stacktrace` + `record.context`).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `options` | `JsonFormatterOptions` | `{}` | Opciones de esquema e indentación del formateador JSON. |

**Retorno:** `LogFormatter`.

```ts
import {
    createJsonFormatter,
    createLogger,
    ConsoleTransport,
    FileTransport,
    type JsonFormatterOptions,
} from "@co-company/logger";

const otelOptions: JsonFormatterOptions = {
    preset: "otel", // Esquema OpenTelemetry Logs Data Model
    space: undefined, // Una sola línea (NDJSON) usando safeJsonStringify
};

const gcpReadableOptions: JsonFormatterOptions = {
    preset: "gcp", // Esquema Google Cloud Logging (severity, time, logging.googleapis.com/trace)
    space: 2, // Indentación de 2 espacios para inspección manual
};

const otelFormatter = createJsonFormatter(otelOptions);
const gcpFormatter = createJsonFormatter(gcpReadableOptions);

const logger = createLogger({
    service: "payments-api", // Se mapea a Resource["service.name"] en OTel
    project: "co-platform", // Se mapea a Resource["service.namespace"] en OTel
    version: "1.5.0", // Se mapea a Resource["service.version"] en OTel
    environment: "production", // Entorno
    format: otelFormatter, // Formateador por defecto
    transports: [
        new ConsoleTransport({ format: otelFormatter }), // Consola en formato OTel NDJSON
        new FileTransport({ filePath: "./logs/gcp-debug.json", format: gcpFormatter }), // Archivo en formato GCP
    ],
});

logger.info("Pago confirmado", {
    traceId: "4bf92f3577b34da6a3ce929d0e0e4736",
    spanId: "00f067aa0ba902b7",
    processedAt: Temporal.Now.instant().toString(),
    amount: 120.5,
});
```

---

## 2. `pretty.ts` — Formateador legible para consola

### `PrettyFormatterOptions`

Opciones de configuración para `createPrettyFormatter`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `colors` | `ColorMode \| undefined` (`boolean \| "auto"`) | `"auto"` (resuelto vía `resolveColorsEnabled`) | Activa, desactiva o autodetecta colores ANSI. |
| `shortIds` | `boolean \| undefined` | `true` | Si es `true`, acorta IDs de contexto (`req:`, `trace:`, `tenant:`, `user:`) mayores a 10 caracteres a sus primeros 8 caracteres. |
| `showService` | `boolean \| undefined` | `true` | Muestra el badge `[service:module]` cuando `service` o `module` están presentes. |
| `showTimestamp` | `boolean \| undefined` | `true` | Muestra la marca temporal al inicio de la línea (si `formattedTimestamp` es `undefined`, usa `formatLocalDateTime(record.timestamp)` como respaldo). |

### `resolveColorsEnabled(mode, env?)`

Determina si los colores ANSI deben habilitarse según `mode` y las variables estándar de terminal:

1. Si `mode` es `boolean`, retorna `mode` directamente.
2. Si `env.NO_COLOR` está definida (con cualquier valor, incluso `""`), retorna `false`.
3. Si `env.FORCE_COLOR` está definida y no es `"0"` ni `"false"`, retorna `true`.
4. Si `env.CI` está definida y no es `"0"` ni `"false"`, retorna `false`.
5. En otro caso, retorna `Boolean(process.stdout?.isTTY)` (o `false` fuera de Node.js).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `mode` | `ColorMode \| undefined` | *(requerido; puede ser `undefined`)* | Preferencia explícita (`true`, `false`) o detección automática (`"auto"` / `undefined`). |
| `env` | `Record<string, string \| undefined>` | `process.env` (o `{}` fuera de Node) | Diccionario de variables de entorno a inspeccionar (`NO_COLOR`, `FORCE_COLOR`, `CI`). |

**Retorno:** `boolean`.

### `createPrettyFormatter(options?)`

Crea un `LogFormatter` orientado a lectura humana que renderiza:
- Timestamp opcional en gris.
- Etiqueta de nivel coloreada (`TRACE`, `DEBUG`, `INFO `, `WARN `, `ERROR`, `FATAL`).
- Badge `[service:module]` en azul.
- Badges de trazabilidad `[req:... trace:... tenant:... user:...]` en magenta (priorizando `correlationId` sobre `requestId`).
- Mensaje principal y separador `|` seguido de metadatos escalares `clave=valor` (coloreando `statusCode` por rango HTTP: `2xx` verde, `3xx` cian, `4xx` amarillo, `5xx` rojo brillante).
- Metadatos anidados (objetos/arreglos) indentados en bloque JSON debajo de la línea principal.
- Bloque de error con `stack` (o `name: message (code, statusCode)`), `details` y cadena recursiva `Caused by:`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `options` | `PrettyFormatterOptions` | `{}` | Configuración visual del formateador legible. |

**Retorno:** `LogFormatter`.

```ts
import {
    createPrettyFormatter,
    resolveColorsEnabled,
    createLogger,
    type PrettyFormatterOptions,
} from "@co-company/logger";

const colorsActive = resolveColorsEnabled("auto", {
    FORCE_COLOR: "1", // Fuerza colores aunque stdout no sea TTY
});

const prettyOptions: PrettyFormatterOptions = {
    colors: colorsActive, // Resultado booleano de la detección de colores
    shortIds: false, // Muestra los UUID completos en vez de truncarlos a 8 caracteres
    showService: true, // Muestra [catalog-api:products]
    showTimestamp: true, // Muestra la hora formateada con Temporal
};

const prettyFormatter = createPrettyFormatter(prettyOptions);

const logger = createLogger({
    service: "catalog-api", // Aparece en el badge azul
    module: "products", // Se concatena como [catalog-api:products]
    format: prettyFormatter, // Usa la instancia personalizada
    timestamp: "local", // YYYY-MM-DD HH:mm:ss.SSS
});

logger.warn("Respuesta lenta del proveedor", {
    correlationId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
    statusCode: 503, // Coloreado en rojo brillante por ser >= 500
    durationMs: 2450,
    retryPolicy: { attempts: 3, nextRetryAt: Temporal.Now.instant().add({ seconds: 5 }).toString() },
});
```
