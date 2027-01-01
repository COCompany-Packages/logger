> **Language:** **English** | [Español](./security.es.md) · [Package README](../../README.md)

# Security & Redaction

```ts
import {
    createRedactor,
    DEFAULT_REDACTION_REPLACEMENT,
    DEFAULT_SENSITIVE_KEY_PATTERNS,
    DEFAULT_SENSITIVE_KEYS,
    type Redactor,
} from "@co-company/logger/security";
```

## Overview

The `@co-company/logger/security` subpath provides the runtime-agnostic redaction and log-sanitization engine used internally by `@co-company/logger`. It has zero `node:*` dependencies, so it can run safely in Node.js services, browsers, Web Workers, edge runtimes, and tests.

Use it directly when you need to:

- Redact sensitive object keys before passing data to third-party SDKs, audit tables, or external telemetry pipelines.
- Scrub inline secrets (Bearer/Basic headers, JWTs, PEM private key blocks, database/stream URL credentials, and sensitive query parameters) from arbitrary text or HTTP request paths.
- Neutralize ANSI escape sequences, ASCII control characters, and CRLF/LF log-forging payloads.
- Optionally mask email addresses in free-form text while keeping the domain readable for diagnostics.
- Share or extend the built-in `DEFAULT_SENSITIVE_KEYS` and `DEFAULT_SENSITIVE_KEY_PATTERNS` lists consistently across your application.

---

## API Reference

### Exported Symbols

| Symbol | Kind | Summary |
| --- | --- | --- |
| `DEFAULT_REDACTION_REPLACEMENT` | `const` | Default placeholder string (`"[REDACTED]"`). |
| `DEFAULT_SENSITIVE_KEYS` | `const` | Built-in list of 55 exact (case-insensitive) sensitive property names. |
| `DEFAULT_SENSITIVE_KEY_PATTERNS` | `const` | Built-in list of 19 regular expressions matched against lowercased property names. |
| `Redactor` | `interface` | Contract returned by `createRedactor(...)`. |
| `createRedactor` | `function` | Factory that creates a configured `Redactor` instance. |

> **Related type:** `createRedactor` accepts `RedactionOptions`, which is defined in the package root types (`@co-company/logger`) and documented below.

### Constants

#### `DEFAULT_REDACTION_REPLACEMENT`

```ts
export const DEFAULT_REDACTION_REPLACEMENT: string = "[REDACTED]";
```

Default replacement string used whenever a key or inline secret is redacted and `options.replacement` is not specified.

#### `DEFAULT_SENSITIVE_KEYS`

```ts
export const DEFAULT_SENSITIVE_KEYS: readonly string[];
```

Exact, case-insensitive property names (55 entries) covering API, media server, authentication, payment, infrastructure, and PII fields:

| Category | Keys |
| --- | --- |
| **HTTP & Auth Headers** | `authorization`, `proxy-authorization`, `cookie`, `set-cookie`, `x-api-key`, `x-auth-token`, `x-internal-secret`, `x-service-secret` |
| **Passwords & Secrets** | `password`, `passwd`, `pass`, `pwd`, `secret`, `jwt_secret`, `jwtsecret`, `cookie_secret`, `webhook_secret`, `signing_secret`, `client_secret`, `clientsecret`, `smtp_pass`, `redis_password`, `postgres_password` |
| **Tokens, Keys & Credentials** | `token`, `access_token`, `accesstoken`, `refresh_token`, `refreshtoken`, `id_token`, `idtoken`, `api_key`, `apikey`, `jwt`, `streamkey`, `stream_key`, `streamkeys`, `private_key`, `privatekey`, `credential`, `credentials`, `signature` |
| **Database & Connection Strings** | `database_url`, `redis_url`, `connectionstring`, `connection_string` |
| **Payment & PII / MFA** | `creditcard`, `credit_card`, `cardnumber`, `card_number`, `cvv`, `cvc`, `ssn`, `pin`, `otp`, `totp` |

#### `DEFAULT_SENSITIVE_KEY_PATTERNS`

```ts
export const DEFAULT_SENSITIVE_KEY_PATTERNS: readonly RegExp[];
```

Regular expressions (19 entries) tested against lowercased property names:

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

### Function: `createRedactor`

```ts
export function createRedactor(options?: RedactionOptions): Redactor;
```

Creates a configured `Redactor` instance. When called with no arguments (`createRedactor()`), all protections are enabled except email PII masking (`redactPiiEmails: false`).

#### `RedactionOptions`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `true` | Master toggle. When `false`, `isSensitiveKey` returns `false`, `sanitizeString` and `sanitizeUrl` return input untouched, and `redactKeyValue` returns `{ redacted: false, value }`. |
| `replacement` | `string` | `"[REDACTED]"` (`DEFAULT_REDACTION_REPLACEMENT`) | Placeholder substituted for redacted values and inline secrets. |
| `keys` | `readonly string[]` | `[]` | Additional exact key names (lowercased internally) merged with `DEFAULT_SENSITIVE_KEYS`. |
| `keyPatterns` | `readonly RegExp[]` | `[]` | Additional regex patterns appended to `DEFAULT_SENSITIVE_KEY_PATTERNS`. |
| `allowKeys` | `readonly string[]` | `[]` | Case-insensitive allowlist. If a key is in `allowKeys`, `isSensitiveKey(key)` always returns `false` (overrides both default and custom keys/patterns). |
| `sanitizeStrings` | `boolean` | `true` | Scrubs PEM private key blocks, `Bearer`/`Basic` auth headers, JWTs, URL credentials & query secrets (when `redactUrls` is `true`), and emails (when `redactPiiEmails` is `true`). |
| `redactUrls` | `boolean` | `true` | Redacts credentials and sensitive query parameters in `sanitizeUrl(...)` and inside inline URLs/paths processed by `sanitizeString(...)`. |
| `redactPiiEmails` | `boolean` | `false` | Masks email addresses in `sanitizeString(...)` (e.g. `maria.lopez@example.com` → `ma***@example.com`, `a@example.com` → `a***@example.com`). |
| `sanitizeControlChars` | `boolean` | `true` | Strips ANSI escape sequences and ASCII control characters (preserving `\t`), and escapes `\r?\n` to literal `\n` unless `allowNewlines: true` is passed to `sanitizeString`. |
| `customRedactor` | `(key: string, value: unknown) => unknown` | `undefined` | Custom per-field hook executed before `isSensitiveKey` inside `redactKeyValue`. Return any value other than `undefined` to override and mark `{ redacted: true, value }`. Return `undefined` to fall through to default key matching. |

**Return value:** `Redactor`

**Thrown errors:** None. Malformed percent-encoded query parameter keys inside URL sanitization are caught internally and evaluated using the raw key segment.

### Interface: `Redactor`

| Member | Signature / Type | Description |
| --- | --- | --- |
| `enabled` | `readonly boolean` | Whether redaction is active for this instance. |
| `replacement` | `readonly string` | Active replacement string (defaults to `"[REDACTED]"`). |
| `isSensitiveKey` | `(key: string) => boolean` | Returns `true` if `enabled` is `true`, the lowercased key is not in `allowKeys`, and it matches either the key set (`DEFAULT_SENSITIVE_KEYS` + `options.keys`) or any pattern (`DEFAULT_SENSITIVE_KEY_PATTERNS` + `options.keyPatterns`). |
| `sanitizeString` | `(input: string, options?: { readonly allowNewlines?: boolean }) => string` | Applies control-character/ANSI stripping (when `sanitizeControlChars: true`), newline escaping (unless `options.allowNewlines` is `true`), inline secret scrubbing (when `sanitizeStrings: true`), inline URL/query redaction (when `sanitizeStrings && redactUrls`), and optional email masking (when `sanitizeStrings && redactPiiEmails`). |
| `sanitizeUrl` | `(input: string) => string` | When `enabled && redactUrls`, redacts URL credentials (`user:pass@` → `user:[REDACTED]@`, single-token `token@` → `[REDACTED]@`) and redacts sensitive query parameter values while preserving any `#hash` fragment. |
| `redactKeyValue` | `(key: string, value: unknown) => { readonly redacted: boolean; readonly value: unknown }` | Evaluates `customRedactor` first (if configured), then `isSensitiveKey(key)`. Returns `{ redacted: true, value }` when redacted, or `{ redacted: false, value }` otherwise. |

---

## Built-in Sanitization Rules

### Inline Secret Patterns (`sanitizeStrings: true`)

| Pattern | Example Input | Output (default replacement) |
| --- | --- | --- |
| PEM private key block | `-----BEGIN RSA PRIVATE KEY-----\nMII...\n-----END RSA PRIVATE KEY-----` | `[REDACTED]` |
| `Bearer` / `Basic` header | `Authorization: Bearer eyJhb...` | `Authorization: Bearer [REDACTED]` |
| JWT (3-segment `eyJ...`) | `token=eyJhbGciOiJI.eyJzdWIiOiIxMjM0.SflKxwRJSMe` | `token=[REDACTED]` |
| URL user & password | `postgres://app_user:s3cr3t@db.internal:5432/prod` | `postgres://app_user:[REDACTED]@db.internal:5432/prod` |
| URL single credential token | `https://ghp_exampletoken@github.com/org/repo.git` | `https://[REDACTED]@github.com/org/repo.git` |
| Email (`redactPiiEmails: true`) | `Contact maria.lopez@example.com or a@example.com` | `Contact ma***@example.com or a***@example.com` |

Supported schemes for URL credential redaction: `postgres`, `postgresql`, `mysql`, `mariadb`, `mongodb`, `mongodb+srv`, `redis`, `rediss`, `amqp`, `amqps`, `http`, `https`, `rtmp`, `rtmps`, `rtsp`, `rtsps`.

> **Note:** `sanitizeUrl` preserves the username in `user:pass@` URLs (replacing only the password) so operators can still identify which account connected. Single-token URLs (`token@`) are redacted in full.

### Sensitive Query Parameters

Query parameters are matched case-insensitively after `decodeURIComponent` (falling back to raw key on invalid encoding) against both `isSensitiveKey(decodedKey)` and the internal sensitive query parameter list:

`key`, `token`, `access_token`, `refresh_token`, `id_token`, `api_key`, `apikey`, `pass`, `password`, `pwd`, `secret`, `streamkey`, `stream_key`, `auth`, `psk`, `sig`, `signature`, `credential`, `x-api-key`, `internal_relay`.

### Control Character & ANSI Handling (`sanitizeControlChars: true`)

- Removes ANSI escape codes matching `/\x1b\[[0-9;]*[A-Za-z]/g`.
- Removes ASCII control characters `0x00–0x08`, `0x0B`, `0x0C`, `0x0E–0x1F`, and `0x7F` (tab `\t` / `0x09` is preserved).
- Replaces `\r?\n` with literal `\\n` unless `{ allowNewlines: true }` is passed to `sanitizeString`.

### Precedence Inside `redactKeyValue`

1. If `enabled === false` → `{ redacted: false, value }`.
2. If `customRedactor` is defined and returns anything other than `undefined` → `{ redacted: true, value: customResult }` (runs **before** `allowKeys`).
3. If `isSensitiveKey(key)` is `true` → `{ redacted: true, value: replacement }`.
4. Otherwise → `{ redacted: false, value }`.

---

## Examples

### Quick Start

```ts
import { createRedactor, DEFAULT_REDACTION_REPLACEMENT } from "@co-company/logger/security";

const redactor = createRedactor();
const recordedAt = Temporal.Now.instant().toString();

console.log(redactor.replacement === DEFAULT_REDACTION_REPLACEMENT); // true
console.log(redactor.isSensitiveKey("X-Api-Key")); // true
console.log(redactor.isSensitiveKey("requestId")); // false

const safeMessage = redactor.sanitizeString(
    `[${recordedAt}] Upstream failed: Bearer abc.def.ghi\nnext=line`,
);
// "[2026-12-31T18:14:07Z] Upstream failed: Bearer [REDACTED]\\nnext=line"

const safeUrl = redactor.sanitizeUrl(
    "postgres://svc_orders:super-secret@pg.internal:5432/orders?sslmode=require&token=xyz#main",
);
// "postgres://svc_orders:[REDACTED]@pg.internal:5432/orders?sslmode=require&token=[REDACTED]#main"
```

### Custom Keys, Allowlist, and Email PII Masking

```ts
import { createRedactor } from "@co-company/logger/security";

const auditRedactor = createRedactor({
    replacement: "***",
    keys: ["national_id", "taxCode"],
    keyPatterns: [/^internal[-_]?pin/i],
    // Keep non-sensitive token counter readable despite matching default "token" checks if named precisely
    allowKeys: ["x-auth-token-version"],
    redactPiiEmails: true,
});

const checkedAt = Temporal.Now.zonedDateTimeISO("America/Bogota").toString();

const fields = {
    taxCode: "CO-900123456-7",
    "x-auth-token-version": "v2",
    "internal-pin-hash": "9f86d081",
    notes: `Verified by maria.gomez@co-company.example at ${checkedAt}`,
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
//   notes: "Verified by ma***@co-company.example at ..."
// }
```

### Partial Masking with `customRedactor` (Error-Safe Audit Helper)

```ts
import { createRedactor, DEFAULT_SENSITIVE_KEYS } from "@co-company/logger/security";

const paymentRedactor = createRedactor({
    customRedactor(key, value) {
        // Keep only the last 4 digits of a payment card number for support triage
        if (key.toLowerCase() === "cardnumber" && typeof value === "string" && value.length >= 4) {
            return `****-****-****-${value.slice(-4)}`;
        }
        // Return undefined so DEFAULT_SENSITIVE_KEYS and patterns still handle everything else
        return undefined;
    },
});

// Verify a default key is covered
const tracksCvv = DEFAULT_SENSITIVE_KEYS.includes("cvv"); // true

const cardResult = paymentRedactor.redactKeyValue("cardNumber", "4111111111114242");
// { redacted: true, value: "****-****-****-4242" }

const cvvResult = paymentRedactor.redactKeyValue("cvv", "842");
// { redacted: true, value: "[REDACTED]" }

// Preserve newlines when sanitizing stack traces before storing them
const rawStack = `Error: Payment declined\n\x1b[31m  at charge (billing.ts:42)\x1b[0m`;
const safeStack = paymentRedactor.sanitizeString(rawStack, { allowNewlines: true });
const expiresOn = Temporal.PlainDate.from("2027-01-31").toString();

console.log({ tracksCvv, cardResult, cvvResult, safeStack, expiresOn });
```

### Extending a Logger Configuration with `RedactionOptions`

```ts
import { createBrowserLogger } from "@co-company/logger/browser";

// Pass the exact same redaction configuration shape to any logger factory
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

checkoutLogger.info("Checkout initiated", {
    at: Temporal.Now.instant().toString(),
    iban: "DE89370400440532013000",
    shippingCode: "DROP-9841",
    customerNote: "Send receipt to buyer@example.com",
});
```

---

## See Also

- [Context Propagation](./context.md) — Node.js `AsyncLocalStorage` context store.
- [Browser Logger](./browser.md) — Zero-Node-dependency browser entrypoint using `createRedactor`.
