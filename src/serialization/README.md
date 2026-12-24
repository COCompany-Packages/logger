# `src/serialization/` — Serialización segura de valores, errores y JSON

Esta carpeta (`serializer.ts`) garantiza que cualquier dato pasado a un log —incluyendo objetos profundamente anidados, referencias circulares, `Error` con `cause` o `AggregateError`, tipos `Temporal`, `BigInt`, `Map`, `Set`, `URL`, `RegExp`, `Buffer`, `TypedArray` y `Symbol`— se convierta en una estructura segura, redactada, acotada en tamaño y serializable a JSON sin lanzar excepciones.

---

## 1. `ResolvedSerializationOptions`

Interfaz con las opciones de serialización ya normalizadas con todos sus valores numéricos por defecto resueltos.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `maxDepth` | `number` | `6` | Profundidad máxima de anidamiento de objetos/arreglos antes de devolver `"[MaxDepth]"` o `"[Array(n)]"`. |
| `maxArrayLength` | `number` | `50` | Límite máximo de elementos serializados en arreglos, `Map`, `Set` y `AggregateError.errors`. |
| `maxStringLength` | `number` | `4096` | Longitud máxima por cadena antes de truncar con `...[truncated N chars]` (en `error.stack` se permite `maxStringLength * 2`). |
| `includeStack` | `boolean \| "errors-only"` | Recibido por parámetro (`defaultIncludeStack`) | Si es `true`, siempre incluye `stack`; si es `false`, nunca; si es `"errors-only"`, solo cuando `level` es `"error"` o `"fatal"`. |
| `maxErrorCauseDepth` | `number` | `4` | Profundidad máxima al recorrer recursivamente `error.cause`. |
| `errorSerializer` | `((error: Error) => SerializedError) \| undefined` | `undefined` | Función opcional que sustituye completamente la serialización integrada de `Error`. |

---

## 2. `resolveSerializationOptions(options, defaultIncludeStack)`

Combina las `SerializationOptions` opcionales provistas por el usuario con las constantes internas seguras (`maxDepth = 6`, `maxArrayLength = 50`, `maxStringLength = 4096`, `maxErrorCauseDepth = 4`) y la política por defecto de `includeStack` derivada del entorno.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `options` | `SerializationOptions \| undefined` | *(requerido; puede ser `undefined`)* | Opciones parciales de serialización configuradas por el usuario. |
| `defaultIncludeStack` | `boolean \| "errors-only"` | *(requerido)* | Política de inclusión de stack trace por defecto cuando `options?.includeStack` no se especifica. |

**Retorno:** `ResolvedSerializationOptions`.

---

## 3. `serializeError(error, redactor, options, level, causeDepth?, seen?)`

Convierte una instancia de `Error` en un `SerializedError` seguro:
- Si existe `options.errorSerializer`, delega directamente en él.
- Detecta referencias circulares entre errores devolviendo `{ name, message: "[Circular Error]" }`.
- Extrae `name`, `message` (sanitizado y truncado), `code` (`string | number`), `statusCode` (de `error.statusCode` o `error.status` finito), `stack` (respetando `includeStack` y preservando saltos de línea), `cause` (recursivo hasta `maxErrorCauseDepth`), `errors` (si es `AggregateError`, acotado por `maxArrayLength`) y `details`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `error` | `Error` | *(requerido)* | Instancia de error a serializar. |
| `redactor` | `Redactor` | *(requerido)* | Redactor usado para sanitizar mensaje, stack, `details` y `cause`. |
| `options` | `ResolvedSerializationOptions` | *(requerido)* | Límites de serialización y política de `includeStack`. |
| `level` | `LogLevel` | *(requerido)* | Nivel del log actual (usado para evaluar `includeStack: "errors-only"`). |
| `causeDepth` | `number` | `0` | Profundidad actual en la cadena `error.cause`. |
| `seen` | `WeakSet<object>` | `new WeakSet()` | Conjunto de objetos ya visitados para cortar ciclos. |

**Retorno:** `SerializedError`.

---

## 4. `serializeValue(value, redactor, options, level, depth?, seen?)`

Recorre y transforma recursivamente cualquier valor arbitrario en una representación segura y redactada:
- **Primitivos**: `null`, `undefined`, `boolean`, `number` (infinitos/`NaN` convertidos a string), `bigint` (`"123n"`), `string` (sanitizado y truncado), `symbol` (`value.toString()`), `function` (`"[Function nombre]"`).
- **Tipos especiales**: `Temporal.Instant`, `Temporal.ZonedDateTime`, `Temporal.PlainDate`, `Temporal.PlainTime`, `Temporal.PlainDateTime`, `Temporal.Duration` → `.toString()`; `URL` → `redactor.sanitizeUrl(...)`; `RegExp` → `.toString()`; `Buffer` → `"[Buffer N bytes]"`; `ArrayBufferView` → `"[Uint8Array N bytes]"`; `Error` → `serializeError(...)`.
- **Colecciones y objetos**: arreglos (truncados en `maxArrayLength`), `Map` (convertido a objeto aplicando `redactor.redactKeyValue` a cada entrada), `Set` (convertido a arreglo) y objetos planos (omitiendo valores `undefined`, redactando claves sensibles y protegiendo ciclos con `"[Circular]"` y profundidad con `"[MaxDepth]"`).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | *(requerido)* | Valor arbitrario a serializar. |
| `redactor` | `Redactor` | *(requerido)* | Redactor aplicado a claves, strings y URLs. |
| `options` | `ResolvedSerializationOptions` | *(requerido)* | Límites de profundidad, longitud y errores. |
| `level` | `LogLevel` | *(requerido)* | Nivel de log propagado si se encuentran instancias de `Error` anidadas. |
| `depth` | `number` | `0` | Nivel de profundidad actual en la recursión. |
| `seen` | `WeakSet<object>` | `new WeakSet()` | Conjunto de ancestros activos para detectar referencias circulares. |

**Retorno:** `unknown`.

---

## 5. `safeJsonStringify(value)`

Serializa un valor a cadena JSON sin lanzar errores ante `BigInt` o referencias circulares. Primero intenta la ruta rápida `JSON.stringify(value)`; si falla, aplica un *replacer* de respaldo que convierte `bigint` en `"<valor>n"` y sustituye referencias circulares por `"[Circular]"`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `unknown` | *(requerido)* | Objeto o valor a convertir en cadena JSON. |

**Retorno:** `string`.

---

## 6. Ejemplo práctico completo

```ts
import {
    createRedactor,
    resolveSerializationOptions,
    serializeError,
    serializeValue,
    safeJsonStringify,
    type ResolvedSerializationOptions,
} from "@co-company/logger";

const redactor = createRedactor({
    redactUrls: true, // Redacta contraseñas y tokens en URLs
    sanitizeStrings: true, // Sanitiza secretos embebidos en texto
});

const options: ResolvedSerializationOptions = resolveSerializationOptions(
    {
        maxDepth: 4, // Corta anidamiento a partir del nivel 4
        maxArrayLength: 10, // Limita arreglos, Maps y Sets a 10 elementos
        maxStringLength: 500, // Trunca cadenas mayores a 500 caracteres
        includeStack: "errors-only", // Incluye stack únicamente para "error" y "fatal"
        maxErrorCauseDepth: 3, // Recorre hasta 3 causas encadenadas
    },
    true, // defaultIncludeStack de respaldo si includeStack no se hubiera definido
);

// 1. Serialización de errores encadenados
const rootCause = new Error("Conexión rechazada en postgres://admin:secret@db:5432/main");
const appError = Object.assign(new Error("No se pudo guardar la orden", { cause: rootCause }), {
    code: "ORDER_PERSIST_FAILED",
    statusCode: 503,
    details: { retryAt: Temporal.Now.instant().add({ seconds: 10 }) },
});

const serializedErr = serializeError(appError, redactor, options, "error");

// 2. Serialización de valores complejos (Temporal, BigInt, URL, Buffer, referencias circulares)
const payload: Record<string, unknown> = {
    occurredAt: Temporal.Now.zonedDateTimeISO("UTC"), // Se serializa con .toString()
    invoiceNumber: 9007199254740993n, // Se convierte a "9007199254740993n"
    endpoint: new URL("https://api.co.com/v1/sync?api_key=super-secret"), // Query param redactado
    rawChunk: Buffer.from("hello"), // "[Buffer 5 bytes]"
    password: "mi-password-secreta", // "[REDACTED]"
};
payload.self = payload; // Referencia circular manejada de forma segura

const safeObj = serializeValue(payload, redactor, options, "info");
const jsonLine = safeJsonStringify({ safeObj, serializedErr });

console.log(jsonLine);
```
