# `src/security/` — Motor de redacción de secretos y sanitización

Esta carpeta implementa el submódulo `@co-company/logger/security` (`index.ts` y `redactor.ts`), responsable de prevenir fugas de credenciales, tokens, claves privadas, secretos en URLs, PII (correos electrónicos) y ataques de *log forging* / inyección de secuencias ANSI.

---

## 1. `index.ts` — Re-exportaciones del submódulo

Re-exporta toda la API pública de `redactor.ts`:
- `DEFAULT_REDACTION_REPLACEMENT`
- `DEFAULT_SENSITIVE_KEYS`
- `DEFAULT_SENSITIVE_KEY_PATTERNS`
- `createRedactor`
- `type Redactor`

---

## 2. Constantes exportadas (`redactor.ts`)

### `DEFAULT_REDACTION_REPLACEMENT`

Cadena por defecto con la que se sustituyen los valores redactados: `"[REDACTED]"`.

### `DEFAULT_SENSITIVE_KEYS`

Lista inmutable (`readonly string[]`) de 57 nombres exactos de claves sensibles (evaluados en minúsculas) que cubren autenticación, cabeceras HTTP, JWT, streaming (`streamkey`, `stream_key`, `streamkeys`), bases de datos, pagos y códigos de un solo uso:
`authorization`, `proxy-authorization`, `cookie`, `set-cookie`, `password`, `passwd`, `pass`, `pwd`, `secret`, `token`, `access_token`, `accesstoken`, `refresh_token`, `refreshtoken`, `id_token`, `idtoken`, `api_key`, `apikey`, `x-api-key`, `x-auth-token`, `x-internal-secret`, `x-service-secret`, `jwt`, `jwt_secret`, `jwtsecret`, `cookie_secret`, `webhook_secret`, `signing_secret`, `streamkey`, `stream_key`, `streamkeys`, `private_key`, `privatekey`, `client_secret`, `clientsecret`, `smtp_pass`, `redis_password`, `postgres_password`, `database_url`, `redis_url`, `connectionstring`, `connection_string`, `credential`, `credentials`, `creditcard`, `credit_card`, `cardnumber`, `card_number`, `cvv`, `cvc`, `ssn`, `pin`, `otp`, `totp`, `signature`.

### `DEFAULT_SENSITIVE_KEY_PATTERNS`

Lista inmutable (`readonly RegExp[]`) de 19 expresiones regulares evaluadas contra el nombre en minúsculas de cada clave:
`/password/i`, `/passwd/i`, `/secret/i`, `/api[-_]?key/i`, `/access[-_]?token/i`, `/refresh[-_]?token/i`, `/id[-_]?token/i`, `/auth[-_]?token/i`, `/bearer/i`, `/private[-_]?key/i`, `/stream[-_]?key/i`, `/client[-_]?secret/i`, `/webhook[-_]?secret/i`, `/signing[-_]?key/i`, `/encryption[-_]?key/i`, `/session[-_]?token/i`, `/credit[-_]?card/i`, `/card[-_]?number/i`, `/^x-.*(secret|token|key|auth)$/i`.

---

## 3. Interfaz `Redactor` (`redactor.ts`)

Contrato del objeto devuelto por `createRedactor`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `enabled` | `boolean` (solo lectura) | `true` | Indica si la redacción y sanitización están activas. |
| `replacement` | `string` (solo lectura) | `"[REDACTED]"` | Texto de sustitución utilizado al enmascarar secretos. |
| `isSensitiveKey` | `(key: string) => boolean` | — | Evalúa si un nombre de propiedad debe redactarse (respetando `allowKeys`, `DEFAULT_SENSITIVE_KEYS` + `keys` y `DEFAULT_SENSITIVE_KEY_PATTERNS` + `keyPatterns`). |
| `sanitizeString` | `(input: string, options?: { readonly allowNewlines?: boolean }) => string` | `options.allowNewlines = false` | Limpia secuencias ANSI, caracteres de control y saltos de línea (si `allowNewlines` es `false`), y enmascara claves privadas PEM, cabeceras `Bearer`/`Basic`, JWTs (`eyJ...`), credenciales en URLs, query params sensibles y (opcionalmente) correos electrónicos. |
| `sanitizeUrl` | `(input: string) => string` | — | Enmascara contraseñas embebidas en URLs (`postgres://user:pass@host`, `https://`, `redis://`, `rtmps://`, etc.) y valores de parámetros de consulta sensibles (`token`, `key`, `api_key`, `password`, `streamKey`, `sig`, `psk`, etc.), preservando el fragmento `#hash`. |
| `redactKeyValue` | `(key: string, value: unknown) => { readonly redacted: boolean; readonly value: unknown }` | — | Evalúa primero `customRedactor` y luego `isSensitiveKey(key)`; devuelve `{ redacted: true, value: ... }` si el valor fue sustituido o `{ redacted: false, value }` si debe continuar su serialización normal. |

---

## 4. `createRedactor(options?)` (`redactor.ts`)

Fábrica que construye una instancia de `Redactor` a partir de `RedactionOptions`.

### Parámetros y propiedades de `RedactionOptions`

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `options` | `RedactionOptions` | `{}` | Objeto de configuración del redactor. |
| `options.enabled` | `boolean \| undefined` | `true` | Habilita o deshabilita globalmente todas las reglas de redacción y sanitización. |
| `options.replacement` | `string \| undefined` | `"[REDACTED]"` (`DEFAULT_REDACTION_REPLACEMENT`) | Marcador que reemplaza los valores secretos redactados. |
| `options.keys` | `readonly string[] \| undefined` | `[]` | Claves exactas adicionales a redactar (se fusionan en minúsculas con `DEFAULT_SENSITIVE_KEYS`). |
| `options.keyPatterns` | `readonly RegExp[] \| undefined` | `[]` | Expresiones regulares adicionales contra nombres de clave (se suman a `DEFAULT_SENSITIVE_KEY_PATTERNS`). |
| `options.allowKeys` | `readonly string[] \| undefined` | `[]` | Lista blanca de nombres de clave (en minúsculas) que nunca serán marcados como sensibles por `isSensitiveKey`. |
| `options.sanitizeStrings` | `boolean \| undefined` | `true` | Redacta patrones inline en cadenas: bloques PEM `PRIVATE KEY`, tokens `Bearer`/`Basic` y JWTs. |
| `options.redactUrls` | `boolean \| undefined` | `true` | Enmascara credenciales `user:pass@` en URLs y parámetros de consulta sensibles en `sanitizeUrl` y `sanitizeString`. |
| `options.redactPiiEmails` | `boolean \| undefined` | `false` | Enmascara direcciones de correo en cadenas (ej. `maria@co.com` → `ma***@co.com`). |
| `options.sanitizeControlChars` | `boolean \| undefined` | `true` | Elimina secuencias ANSI (`\x1b[...`), caracteres de control (`\x00-\x1f`, `\x7f`) y convierte `\r?\n` en `\\n` (salvo cuando `allowNewlines: true`). |
| `options.customRedactor` | `((key: string, value: unknown) => unknown) \| undefined` | `undefined` | Función de enmascaramiento a medida. Si devuelve un valor distinto de `undefined`, reemplaza al original y marca `redacted: true`. |

**Retorno:** `Redactor`.

```ts
import {
    createRedactor,
    DEFAULT_REDACTION_REPLACEMENT,
    DEFAULT_SENSITIVE_KEYS,
    DEFAULT_SENSITIVE_KEY_PATTERNS,
    type Redactor,
} from "@co-company/logger/security";
import type { RedactionOptions } from "@co-company/logger";

const options: RedactionOptions = {
    enabled: true, // Activa todo el motor de seguridad
    replacement: "[OCULTO]", // Reemplaza el valor por defecto DEFAULT_REDACTION_REPLACEMENT ("[REDACTED]")
    keys: ["nationalId", "iban"], // Claves exactas adicionales del dominio
    keyPatterns: [/^fiscal_/i], // Cualquier clave que empiece por "fiscal_"
    allowKeys: ["public_key"], // Excepción explícita aunque coincida con un patrón
    sanitizeStrings: true, // Enmascara Bearer, Basic, JWT y bloques PEM en strings
    redactUrls: true, // Enmascara passwords en connection strings y query params sensibles
    redactPiiEmails: true, // Enmascara emails como "ju***@empresa.com"
    sanitizeControlChars: true, // Previene log forging e inyección ANSI
    customRedactor: (key, value) => {
        // Enmascaramiento parcial personalizado para tarjetas o documentos
        if (key === "lastCardDigits" && typeof value === "string") {
            return `****-${value.slice(-4)}`;
        }
        return undefined; // Delega al comportamiento estándar si devuelve undefined
    },
};

const redactor: Redactor = createRedactor(options);

console.log({
    defaultReplacement: DEFAULT_REDACTION_REPLACEMENT, // "[REDACTED]"
    defaultKeysCount: DEFAULT_SENSITIVE_KEYS.length,
    defaultPatternsCount: DEFAULT_SENSITIVE_KEY_PATTERNS.length,
    isSensitiveIban: redactor.isSensitiveKey("iban"), // true
    isSensitivePublicKey: redactor.isSensitiveKey("public_key"), // false (en allowKeys)
    sanitizedUrl: redactor.sanitizeUrl("postgres://admin:s3cr3t@db.internal:5432/app?token=abc123#top"),
    sanitizedMsg: redactor.sanitizeString("Usuario juan.perez@co.com envió Bearer eyJhbGciOiJIUzI1NiJ9\nFORGED"),
    customField: redactor.redactKeyValue("lastCardDigits", "4111111111114242"), // { redacted: true, value: "****-4242" }
    evaluatedAt: Temporal.Now.instant().toString(),
});
```
