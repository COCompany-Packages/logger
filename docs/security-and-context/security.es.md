> **Idioma:** [English](./security.md) | **Español** · [README del paquete](../../README.es.md)

# Seguridad y Redacción

```ts
import {
    createRedactor,
    DEFAULT_REDACTION_REPLACEMENT,
    DEFAULT_SENSITIVE_KEY_PATTERNS,
    DEFAULT_SENSITIVE_KEYS,
    type Redactor,
} from "@co-company/logger/security";
```

## Descripción general

El subpaquete `@co-company/logger/security` provee el motor de redacción y sanitización de logs agnóstico del runtime que utiliza internamente `@co-company/logger`. No tiene dependencias de `node:*`, por lo que funciona de forma segura en servicios Node.js, navegadores, Web Workers, runtimes edge y pruebas unitarias.

Úsalo directamente cuando necesites:

- Redactar claves sensibles en objetos antes de enviar datos a SDKs de terceros, tablas de auditoría o pipelines externos de telemetría.
- Limpiar secretos embebidos (encabezados `Bearer`/`Basic`, tokens JWT, bloques PEM de claves privadas, credenciales en URLs de bases de datos/streams y parámetros de consulta sensibles) en texto libre o rutas HTTP.
- Neutralizar secuencias de escape ANSI, caracteres de control ASCII e intentos de *log forging* mediante CRLF/LF.
- Enmascarar opcionalmente direcciones de correo electrónico en texto libre conservando el dominio para diagnóstico.
- Reutilizar o extender de forma consistente las listas integradas `DEFAULT_SENSITIVE_KEYS` y `DEFAULT_SENSITIVE_KEY_PATTERNS` en toda tu aplicación.

---

## Referencia de API

### Símbolos exportados

| Símbolo | Tipo | Resumen |
| --- | --- | --- |
| `DEFAULT_REDACTION_REPLACEMENT` | `const` | Cadena de reemplazo predeterminada (`"[REDACTED]"`). |
| `DEFAULT_SENSITIVE_KEYS` | `const` | Lista integrada de 55 nombres exactos de propiedades sensibles (insensibles a mayúsculas/minúsculas). |
| `DEFAULT_SENSITIVE_KEY_PATTERNS` | `const` | Lista integrada de 19 expresiones regulares evaluadas contra nombres de propiedades en minúsculas. |
| `Redactor` | `interface` | Contrato devuelto por `createRedactor(...)`. |
| `createRedactor` | `function` | Fábrica que crea una instancia configurada de `Redactor`. |

> **Tipo relacionado:** `createRedactor` recibe `RedactionOptions`, definido en los tipos raíz del paquete (`@co-company/logger`) y documentado a continuación.

### Constantes

#### `DEFAULT_REDACTION_REPLACEMENT`

```ts
export const DEFAULT_REDACTION_REPLACEMENT: string = "[REDACTED]";
```

Cadena de reemplazo usada cuando se redacta una clave o secreto embebido y no se especifica `options.replacement`.

#### `DEFAULT_SENSITIVE_KEYS`

```ts
export const DEFAULT_SENSITIVE_KEYS: readonly string[];
```

Nombres exactos de propiedades sensibles (55 entradas, comparación insensible a mayúsculas/minúsculas) que cubren API, servidor multimedia, autenticación, pagos, infraestructura y datos personales (PII):

| Categoría | Claves |
| --- | --- |
| **Encabezados HTTP y Auth** | `authorization`, `proxy-authorization`, `cookie`, `set-cookie`, `x-api-key`, `x-auth-token`, `x-internal-secret`, `x-service-secret` |
| **Contraseñas y Secretos** | `password`, `passwd`, `pass`, `pwd`, `secret`, `jwt_secret`, `jwtsecret`, `cookie_secret`, `webhook_secret`, `signing_secret`, `client_secret`, `clientsecret`, `smtp_pass`, `redis_password`, `postgres_password` |
| **Tokens, Claves y Credenciales** | `token`, `access_token`, `accesstoken`, `refresh_token`, `refreshtoken`, `id_token`, `idtoken`, `api_key`, `apikey`, `jwt`, `streamkey`, `stream_key`, `streamkeys`, `private_key`, `privatekey`, `credential`, `credentials`, `signature` |
| **Bases de datos y Cadenas de conexión** | `database_url`, `redis_url`, `connectionstring`, `connection_string` |
| **Pagos, PII y MFA** | `creditcard`, `credit_card`, `cardnumber`, `card_number`, `cvv`, `cvc`, `ssn`, `pin`, `otp`, `totp` |

#### `DEFAULT_SENSITIVE_KEY_PATTERNS`

```ts
export const DEFAULT_SENSITIVE_KEY_PATTERNS: readonly RegExp[];
```

Expresiones regulares (19 entradas) evaluadas sobre el nombre de la propiedad en minúsculas:

- `/password/i`
- `/passwd/i`
- `/secret/i`
- `/api[-_]?key/i`
- `/access[-_]?token/i`
- `/refresh[-_]?token/i`
- `/id[-_]?token/i`
- `/auth[-_]?token/i`
- `/bearer/i`
- `/private[-_]?key/i`
- `/stream[-_]?key/i`
- `/client[-_]?secret/i`
- `/webhook[-_]?secret/i`
- `/signing[-_]?key/i`
- `/encryption[-_]?key/i`
- `/session[-_]?token/i`
- `/credit[-_]?card/i`
- `/card[-_]?number/i`
- `/^x-.*(secret|token|key|auth)$/i`

### Función: `createRedactor`

```ts
export function createRedactor(options?: RedactionOptions): Redactor;
```

Crea una instancia configurada de `Redactor`. Cuando se invoca sin argumentos (`createRedactor()`), todas las protecciones quedan activadas excepto el enmascaramiento de correos (`redactPiiEmails: false`).

#### `RedactionOptions`

| Opción | Tipo | Predeterminado | Descripción |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `true` | Interruptor principal. Cuando es `false`, `isSensitiveKey` devuelve `false`, `sanitizeString` y `sanitizeUrl` devuelven la entrada intacta y `redactKeyValue` devuelve `{ redacted: false, value }`. |
| `replacement` | `string` | `"[REDACTED]"` (`DEFAULT_REDACTION_REPLACEMENT`) | Marcador sustituido en valores redactados y secretos embebidos. |
| `keys` | `readonly string[]` | `[]` | Claves exactas adicionales (convertidas a minúsculas) combinadas con `DEFAULT_SENSITIVE_KEYS`. |
| `keyPatterns` | `readonly RegExp[]` | `[]` | Patrones regex adicionales añadidos a `DEFAULT_SENSITIVE_KEY_PATTERNS`. |
| `allowKeys` | `readonly string[]` | `[]` | Lista blanca insensible a mayúsculas/minúsculas. Si una clave está en `allowKeys`, `isSensitiveKey(key)` siempre devuelve `false` (anula claves y patrones predeterminados o personalizados). |
| `sanitizeStrings` | `boolean` | `true` | Limpia bloques PEM de clave privada, encabezados `Bearer`/`Basic`, JWTs, credenciales y parámetros sensibles en URLs (si `redactUrls` es `true`) y correos (si `redactPiiEmails` es `true`). |
| `redactUrls` | `boolean` | `true` | Redacta credenciales y parámetros de consulta sensibles en `sanitizeUrl(...)` y en URLs/rutas embebidas dentro de `sanitizeString(...)`. |
| `redactPiiEmails` | `boolean` | `false` | Enmascara direcciones de correo en `sanitizeString(...)` (por ejemplo, `maria.lopez@example.com` → `ma***@example.com`, `a@example.com` → `a***@example.com`). |
| `sanitizeControlChars` | `boolean` | `true` | Elimina secuencias ANSI y caracteres de control ASCII (conservando `\t`), y escapa `\r?\n` como `\n` literal salvo que se pase `allowNewlines: true` a `sanitizeString`. |
| `customRedactor` | `(key: string, value: unknown) => unknown` | `undefined` | Hook personalizado ejecutado antes de `isSensitiveKey` dentro de `redactKeyValue`. Devuelve cualquier valor distinto de `undefined` para sobrescribir y marcar `{ redacted: true, value }`. Devuelve `undefined` para delegar al comportamiento predeterminado. |

**Valor de retorno:** `Redactor`

**Errores lanzados:** Ninguno. Los nombres de parámetros codificados con porcentaje inválido en la sanitización de URLs se capturan internamente y se evalúan usando la clave cruda.

### Interfaz: `Redactor`

| Miembro | Firma / Tipo | Descripción |
| --- | --- | --- |
| `enabled` | `readonly boolean` | Indica si la redacción está activa para esta instancia. |
| `replacement` | `readonly string` | Cadena de reemplazo activa (por defecto `"[REDACTED]"`). |
| `isSensitiveKey` | `(key: string) => boolean` | Devuelve `true` si `enabled` es `true`, la clave en minúsculas no está en `allowKeys` y coincide con el conjunto de claves (`DEFAULT_SENSITIVE_KEYS` + `options.keys`) o con algún patrón (`DEFAULT_SENSITIVE_KEY_PATTERNS` + `options.keyPatterns`). |
| `sanitizeString` | `(input: string, options?: { readonly allowNewlines?: boolean }) => string` | Aplica eliminación de ANSI/caracteres de control (cuando `sanitizeControlChars: true`), escape de saltos de línea (salvo que `options.allowNewlines` sea `true`), limpieza de secretos en línea (cuando `sanitizeStrings: true`), redacción de URLs/queries embebidas (cuando `sanitizeStrings && redactUrls`) y enmascaramiento de correos (cuando `sanitizeStrings && redactPiiEmails`). |
| `sanitizeUrl` | `(input: string) => string` | Cuando `enabled && redactUrls`, redacta credenciales en la URL (`user:pass@` → `user:[REDACTED]@`, token único `token@` → `[REDACTED]@`) y reemplaza los valores de parámetros de consulta sensibles conservando cualquier fragmento `#hash`. |
| `redactKeyValue` | `(key: string, value: unknown) => { readonly redacted: boolean; readonly value: unknown }` | Evalúa primero `customRedactor` (si existe) y luego `isSensitiveKey(key)`. Devuelve `{ redacted: true, value }` si fue redactado o `{ redacted: false, value }` en caso contrario. |

---

## Reglas integradas de sanitización

### Patrones de secretos en línea (`sanitizeStrings: true`)

| Patrón | Entrada de ejemplo | Salida (reemplazo por defecto) |
| --- | --- | --- |
| Bloque PEM de clave privada | `-----BEGIN RSA PRIVATE KEY-----\nMII...\n-----END RSA PRIVATE KEY-----` | `[REDACTED]` |
| Encabezado `Bearer` / `Basic` | `Authorization: Bearer eyJhb...` | `Authorization: Bearer [REDACTED]` |
| JWT (3 segmentos `eyJ...`) | `token=eyJhbGciOiJI.eyJzdWIiOiIxMjM0.SflKxwRJSMe` | `token=[REDACTED]` |
| Usuario y contraseña en URL | `postgres://app_user:s3cr3t@db.internal:5432/prod` | `postgres://app_user:[REDACTED]@db.internal:5432/prod` |
| Token único en URL | `https://ghp_exampletoken@github.com/org/repo.git` | `https://[REDACTED]@github.com/org/repo.git` |
| Correo (`redactPiiEmails: true`) | `Contacto maria.lopez@example.com o a@example.com` | `Contacto ma***@example.com o a***@example.com` |

Esquemas soportados para la redacción de credenciales en URLs: `postgres`, `postgresql`, `mysql`, `mariadb`, `mongodb`, `mongodb+srv`, `redis`, `rediss`, `amqp`, `amqps`, `http`, `https`, `rtmp`, `rtmps`, `rtsp`, `rtsps`.

> **Nota:** `sanitizeUrl` conserva el nombre de usuario en URLs `user:pass@` (reemplaza solo la contraseña) para que el equipo de operaciones siga identificando la cuenta. Las URLs con token único (`token@`) se redactan por completo.

### Parámetros de consulta sensibles

Los parámetros de consulta se comparan sin distinguir mayúsculas/minúsculas tras aplicar `decodeURIComponent` (con respaldo a la clave cruda si la codificación es inválida), tanto contra `isSensitiveKey(decodedKey)` como contra la lista interna:

`key`, `token`, `access_token`, `refresh_token`, `id_token`, `api_key`, `apikey`, `pass`, `password`, `pwd`, `secret`, `streamkey`, `stream_key`, `auth`, `psk`, `sig`, `signature`, `credential`, `x-api-key`, `internal_relay`.

### Manejo de caracteres de control y ANSI (`sanitizeControlChars: true`)

- Elimina códigos de escape ANSI que coinciden con `/\x1b\[[0-9;]*[A-Za-z]/g`.
- Elimina caracteres de control ASCII `0x00–0x08`, `0x0B`, `0x0C`, `0x0E–0x1F` y `0x7F` (se conserva el tabulador `\t` / `0x09`).
- Reemplaza `\r?\n` por `\n` literal salvo que se pase `{ allowNewlines: true }` a `sanitizeString`.

### Precedencia dentro de `redactKeyValue`

1. Si `enabled === false` → `{ redacted: false, value }`.
2. Si `customRedactor` está definido y devuelve algo distinto de `undefined` → `{ redacted: true, value: customResult }` (se ejecuta **antes** de `allowKeys`).
3. Si `isSensitiveKey(key)` es `true` → `{ redacted: true, value: replacement }`.
4. En caso contrario → `{ redacted: false, value }`.

---

## Ejemplos

### Inicio rápido

```ts
import { createRedactor, DEFAULT_REDACTION_REPLACEMENT } from "@co-company/logger/security";

const redactor = createRedactor();
const recordedAt = Temporal.Now.instant().toString();

console.log(redactor.replacement === DEFAULT_REDACTION_REPLACEMENT); // true
console.log(redactor.isSensitiveKey("X-Api-Key")); // true
console.log(redactor.isSensitiveKey("requestId")); // false

const safeMessage = redactor.sanitizeString(
    `[${recordedAt}] Fallo upstream: Bearer abc.def.ghi\nsiguiente=linea`,
);
// "[2026-12-31T18:14:07Z] Fallo upstream: Bearer [REDACTED]\\nsiguiente=linea"

const safeUrl = redactor.sanitizeUrl(
    "postgres://svc_orders:super-secret@pg.internal:5432/orders?sslmode=require&token=xyz#main",
);
// "postgres://svc_orders:[REDACTED]@pg.internal:5432/orders?sslmode=require&token=[REDACTED]#main"
```

### Claves personalizadas, lista blanca y enmascaramiento de correos

```ts
import { createRedactor } from "@co-company/logger/security";

const auditRedactor = createRedactor({
    replacement: "***",
    keys: ["national_id", "taxCode"],
    keyPatterns: [/^internal[-_]?pin/i],
    // Permite conservar legible un contador de versión de encabezado sin redactarlo
    allowKeys: ["x-auth-token-version"],
    redactPiiEmails: true,
});

const checkedAt = Temporal.Now.zonedDateTimeISO("America/Bogota").toString();

const fields = {
    taxCode: "CO-900123456-7",
    "x-auth-token-version": "v2",
    "internal-pin-hash": "9f86d081",
    notes: `Verificado por maria.gomez@co-company.example en ${checkedAt}`,
};

const sanitized = Object.fromEntries(
    Object.entries(fields).map(([key, value]) => {
        const result = auditRedactor.redactKeyValue(key, value);
        const safeValue =
            !result.redacted && typeof result.value === "string"
                ? auditRedactor.sanitizeString(result.value)
                : result.value;
        return [key, safeValue];
    }),
);
// {
//   taxCode: "***",
//   "x-auth-token-version": "v2",
//   "internal-pin-hash": "***",
//   notes: "Verificado por ma***@co-company.example en ..."
// }
```

### Enmascaramiento parcial con `customRedactor` (auditoría segura)

```ts
import { createRedactor, DEFAULT_SENSITIVE_KEYS } from "@co-company/logger/security";

const paymentRedactor = createRedactor({
    customRedactor(key, value) {
        // Conserva únicamente los últimos 4 dígitos de la tarjeta para soporte
        if (key.toLowerCase() === "cardnumber" && typeof value === "string" && value.length >= 4) {
            return `****-****-****-${value.slice(-4)}`;
        }
        // Devuelve undefined para que DEFAULT_SENSITIVE_KEYS y los patrones procesen el resto
        return undefined;
    },
});

const tracksCvv = DEFAULT_SENSITIVE_KEYS.includes("cvv"); // true

const cardResult = paymentRedactor.redactKeyValue("cardNumber", "4111111111114242");
// { redacted: true, value: "****-****-****-4242" }

const cvvResult = paymentRedactor.redactKeyValue("cvv", "842");
// { redacted: true, value: "[REDACTED]" }

// Conserva saltos de línea al sanitizar stack traces antes de almacenarlos
const rawStack = `Error: Pago rechazado\n\x1b[31m  at charge (billing.ts:42)\x1b[0m`;
const safeStack = paymentRedactor.sanitizeString(rawStack, { allowNewlines: true });
const expiresOn = Temporal.PlainDate.from("2027-01-31").toString();

console.log({ tracksCvv, cardResult, cvvResult, safeStack, expiresOn });
```

### Integración de `RedactionOptions` en una fábrica de logger

```ts
import { createBrowserLogger } from "@co-company/logger/browser";

// Usa la misma forma de configuración de redacción en cualquier fábrica del paquete
const checkoutLogger = createBrowserLogger({
    service: "checkout-web",
    environment: "production",
    redaction: {
        keys: ["shippingCode"],
        redactPiiEmails: true,
        sanitizeControlChars: true,
        customRedactor(key, value) {
            if (key === "iban" && typeof value === "string") {
                return `${value.slice(0, 4)}***${value.slice(-2)}`;
            }
            return undefined;
        },
    },
});

checkoutLogger.info("Checkout iniciado", {
    at: Temporal.Now.instant().toString(),
    iban: "DE89370400440532013000",
    shippingCode: "DROP-9841",
    customerNote: "Enviar recibo a buyer@example.com",
});
```

---

## Véase también

- [Propagación de contexto](./context.es.md) — Almacén de contexto basado en `AsyncLocalStorage` para Node.js.
- [Logger para navegador](./browser.es.md) — Punto de entrada sin dependencias de Node.js que utiliza `createRedactor`.
