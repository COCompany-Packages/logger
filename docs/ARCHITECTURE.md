# Architecture & Security Design — `@co-company/logger`

> **Language:** **English** | [Español](./ARCHITECTURE.es.md)

---

## 1. Layered Zero-Dependency Architecture

`@co-company/logger` separates the core logging pipeline from transports, security redaction, async context propagation, and optional framework adapters:

```text
packages/logger/
├── src/
│   ├── index.ts                 # Public core exports
│   ├── types.ts                 # Strict interfaces, Temporal-typed LogEntry
│   ├── levels.ts                # TRACE..FATAL + SILENT numeric levels
│   ├── time.ts                  # Pure TC39 Temporal timestamp & duration helpers
│   ├── config.ts                # Environment-aware config resolution (dev/test/prod)
│   ├── core/logger.ts           # Logger engine, .child(), .startTimer()
│   ├── context/                 # AsyncLocalStorage request/trace context
│   ├── security/                # Key/pattern redaction, URL & CRLF sanitization
│   ├── serialization/           # Safe Error/BigInt/Map/Set/circular serializer
│   ├── formatters/              # Pretty ANSI console & JSON (standard/gcp/otel)
│   ├── transports/              # Console, Stream, File, RotatingFile, Memory, Callback
│   └── adapters/                # Optional Express, NestJS, Fastify, Koa, Hono, Compat
└── tests/                       # Node.js >=26 native test runner suite
```

---

## 2. Temporal-Only Timing Contract

- All `LogEntry.timestamp` values are generated from `Temporal.Now.instant()`.
- Local console timestamps use `Temporal.Now.zonedDateTimeISO()`.
- `logger.startTimer()` and HTTP adapters measure elapsed time using `Temporal.Now.instant().since(startedAt).total({ unit: 'milliseconds' })`.
- Zero `Date`, `new Date()`, or `Date.now()` calls exist anywhere in the package.
- Requires `Node.js >= 26.0.0` (`engines.node: ">=26.0.0"`).

---

## 3. Environment Presets

| Environment | Default Level | Default Format | Colors | Stack Traces |
| --- | --- | --- | --- | --- |
| `development` | `debug` | `pretty` | `auto` (TTY + `!NO_COLOR`) | Enabled |
| `test` | `silent` | `json` | `false` | Enabled |
| `production` | `info` | `json` | `false` | Enabled |

---

## 4. Security & Data Redaction

Redaction runs **before formatting and transport dispatch** on every log entry:
1. **Sensitive Keys & RegExp Patterns:** redacts passwords, tokens, API keys, JWTs, secrets, cookies, authorization headers, credit cards, private keys, and connection strings.
2. **Embedded Secret Scrubbing:** masks `Bearer ...` tokens, JWT triples (`eyJ...`), and credentials inside `postgres://user:pass@host` or `redis://:pass@host` URLs.
3. **Query-String Scrubbing:** redacts sensitive query parameters (`token`, `access_token`, `key`, `secret`, `pass`, `auth`, `signature`).
4. **Log-Forging Protection:** strips raw CR/LF and injected ANSI escape sequences from untrusted string inputs.
5. **Safe Error & Cyclic Serialization:** preserves `name`, `message`, `stack`, `code`, `statusCode`, `cause`, and `AggregateError.errors` while breaking circular references and enforcing depth/array limits.

---

## 5. Framework Integration Philosophy

All framework adapters (`express`, `nestjs`, `fastify`, `koa`, `hono`) use **structural TypeScript interfaces** and declare framework packages exclusively under `peerDependencies` with `peerDependenciesMeta.*.optional: true`. Consuming services only pay for the exact subpath they import.
