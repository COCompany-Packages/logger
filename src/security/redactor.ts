import type { RedactionOptions } from "../types.js";

export const DEFAULT_REDACTION_REPLACEMENT = "[REDACTED]";

/**
 * Exact (case-insensitive) sensitive key names covering both API and Media Server
 * plus standard auth, payment, infrastructure, and PII fields.
 */
export const DEFAULT_SENSITIVE_KEYS: readonly string[] = [
    "authorization",
    "proxy-authorization",
    "cookie",
    "set-cookie",
    "password",
    "passwd",
    "pass",
    "pwd",
    "secret",
    "token",
    "access_token",
    "accesstoken",
    "refresh_token",
    "refreshtoken",
    "id_token",
    "idtoken",
    "api_key",
    "apikey",
    "x-api-key",
    "x-auth-token",
    "x-internal-secret",
    "x-service-secret",
    "jwt",
    "jwt_secret",
    "jwtsecret",
    "cookie_secret",
    "webhook_secret",
    "signing_secret",
    "streamkey",
    "stream_key",
    "streamkeys",
    "private_key",
    "privatekey",
    "client_secret",
    "clientsecret",
    "smtp_pass",
    "redis_password",
    "postgres_password",
    "database_url",
    "redis_url",
    "connectionstring",
    "connection_string",
    "credential",
    "credentials",
    "creditcard",
    "credit_card",
    "cardnumber",
    "card_number",
    "cvv",
    "cvc",
    "ssn",
    "pin",
    "otp",
    "totp",
    "signature",
];

/**
 * Regex patterns matched against lowercased property names.
 */
export const DEFAULT_SENSITIVE_KEY_PATTERNS: readonly RegExp[] = [
    /password/i,
    /passwd/i,
    /secret/i,
    /api[-_]?key/i,
    /access[-_]?token/i,
    /refresh[-_]?token/i,
    /id[-_]?token/i,
    /auth[-_]?token/i,
    /bearer/i,
    /private[-_]?key/i,
    /stream[-_]?key/i,
    /client[-_]?secret/i,
    /webhook[-_]?secret/i,
    /signing[-_]?key/i,
    /encryption[-_]?key/i,
    /session[-_]?token/i,
    /credit[-_]?card/i,
    /card[-_]?number/i,
    /^x-.*(secret|token|key|auth)$/i,
];

const SENSITIVE_QUERY_PARAMS: ReadonlySet<string> = new Set([
    "key",
    "token",
    "access_token",
    "refresh_token",
    "id_token",
    "api_key",
    "apikey",
    "pass",
    "password",
    "pwd",
    "secret",
    "streamkey",
    "stream_key",
    "auth",
    "psk",
    "sig",
    "signature",
    "credential",
    "x-api-key",
    "internal_relay",
]);

// Inline secret value patterns
const BEARER_PATTERN = /\b(Bearer|Basic)\s+[A-Za-z0-9\-._~+/]+=*/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const CONNECTION_URL_CREDENTIALS_PATTERN =
    /\b((?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqps?|https?|rtmps?|rtsps?):\/\/)(?:([^:/@\s]+):([^@\s/]+)|([^:/@\s]+))@/gi;
const PRIVATE_KEY_BLOCK_PATTERN =
    /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g;
const EMAIL_PATTERN = /\b([A-Za-z0-9._%+-]{1,64})@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;

// Control chars (excluding \t) that enable log forging / ANSI injection
const CONTROL_CHARS_PATTERN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const ANSI_ESCAPE_PATTERN = /\x1b\[[0-9;]*[A-Za-z]/g;

export interface Redactor {
    readonly enabled: boolean;
    readonly replacement: string;
    isSensitiveKey(key: string): boolean;
    sanitizeString(input: string, options?: { readonly allowNewlines?: boolean }): string;
    sanitizeUrl(input: string): string;
    redactKeyValue(key: string, value: unknown): { readonly redacted: boolean; readonly value: unknown };
}

export function createRedactor(options: RedactionOptions = {}): Redactor {
    const enabled = options.enabled ?? true;
    const replacement = options.replacement ?? DEFAULT_REDACTION_REPLACEMENT;
    const sanitizeStrings = options.sanitizeStrings ?? true;
    const redactUrls = options.redactUrls ?? true;
    const redactPiiEmails = options.redactPiiEmails ?? false;
    const sanitizeControlChars = options.sanitizeControlChars ?? true;
    const customRedactor = options.customRedactor;

    const allowSet = new Set((options.allowKeys ?? []).map((k) => k.toLowerCase()));
    const keySet = new Set([
        ...DEFAULT_SENSITIVE_KEYS,
        ...(options.keys ?? []).map((k) => k.toLowerCase()),
    ]);
    const patterns: readonly RegExp[] = [
        ...DEFAULT_SENSITIVE_KEY_PATTERNS,
        ...(options.keyPatterns ?? []),
    ];

    function isSensitiveKey(key: string): boolean {
        if (!enabled) {
            return false;
        }
        const lower = key.toLowerCase();
        if (allowSet.has(lower)) {
            return false;
        }
        if (keySet.has(lower)) {
            return true;
        }
        return patterns.some((pattern) => pattern.test(lower));
    }

    function sanitizeQueryString(query: string): string {
        if (!query) {
            return query;
        }
        return query
            .split("&")
            .map((segment) => {
                const eqIndex = segment.indexOf("=");
                if (eqIndex === -1) {
                    return segment;
                }
                const rawKey = segment.slice(0, eqIndex);
                let decodedKey = rawKey;
                try {
                    decodedKey = decodeURIComponent(rawKey);
                } catch {
                    // keep raw key
                }
                if (SENSITIVE_QUERY_PARAMS.has(decodedKey.toLowerCase()) || isSensitiveKey(decodedKey)) {
                    return `${rawKey}=${replacement}`;
                }
                return segment;
            })
            .join("&");
    }

    function sanitizeUrl(input: string): string {
        if (!enabled || !redactUrls) {
            return input;
        }
        const redactUrlCredentials = (source: string): string =>
            source.replace(
                CONNECTION_URL_CREDENTIALS_PATTERN,
                (_match, scheme: string, user?: string, _pass?: string, singleToken?: string) => {
                    if (singleToken !== undefined) {
                        return `${scheme}${replacement}@`;
                    }
                    return `${scheme}${user}:${replacement}@`;
                },
            );

        let result = redactUrlCredentials(input);
        const qIndex = result.indexOf("?");
        if (qIndex !== -1) {
            const base = result.slice(0, qIndex);
            const rest = result.slice(qIndex + 1);
            const hashIndex = rest.indexOf("#");
            if (hashIndex !== -1) {
                const query = rest.slice(0, hashIndex);
                const hash = rest.slice(hashIndex);
                result = `${base}?${sanitizeQueryString(query)}${hash}`;
            } else {
                result = `${base}?${sanitizeQueryString(rest)}`;
            }
        }
        return result;
    }

    function sanitizeString(input: string, opts?: { readonly allowNewlines?: boolean }): string {
        if (!enabled) {
            return input;
        }
        let output = input;

        if (sanitizeControlChars) {
            output = output.replace(ANSI_ESCAPE_PATTERN, "");
            output = output.replace(CONTROL_CHARS_PATTERN, "");
            if (!opts?.allowNewlines) {
                output = output.replace(/\r?\n/g, "\\n");
            }
        }

        if (sanitizeStrings) {
            output = output.replace(PRIVATE_KEY_BLOCK_PATTERN, replacement);
            output = output.replace(BEARER_PATTERN, `$1 ${replacement}`);
            output = output.replace(JWT_PATTERN, replacement);
            if (redactUrls) {
                output = output.replace(
                    CONNECTION_URL_CREDENTIALS_PATTERN,
                    (_match, scheme: string, user?: string, _pass?: string, singleToken?: string) => {
                        if (singleToken !== undefined) {
                            return `${scheme}${replacement}@`;
                        }
                        return `${scheme}${user}:${replacement}@`;
                    },
                );
                // Sanitize sensitive query params embedded in paths or URLs (e.g. GET /live/123?token=abc#hash)
                if (output.includes("?") && output.includes("=")) {
                    output = output.replace(/\?([^\s"'`#]+)/g, (_match, queryPart: string) => {
                        return `?${sanitizeQueryString(queryPart)}`;
                    });
                }
            }
            if (redactPiiEmails) {
                output = output.replace(EMAIL_PATTERN, (_match, local: string, domain: string) => {
                    const prefix = local.length > 2 ? local.slice(0, 2) : local.slice(0, 1);
                    return `${prefix}***@${domain}`;
                });
            }
        }

        return output;
    }

    function redactKeyValue(key: string, value: unknown): { readonly redacted: boolean; readonly value: unknown } {
        if (!enabled) {
            return { redacted: false, value };
        }
        if (customRedactor) {
            const customResult = customRedactor(key, value);
            if (customResult !== undefined) {
                return { redacted: true, value: customResult };
            }
        }
        if (isSensitiveKey(key)) {
            return { redacted: true, value: replacement };
        }
        return { redacted: false, value };
    }

    return {
        enabled,
        replacement,
        isSensitiveKey,
        sanitizeString,
        sanitizeUrl,
        redactKeyValue,
    };
}
