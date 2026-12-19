# Arquitectura y Diseño de Seguridad — `@co-company/logger`

> **Idioma:** [English](./ARCHITECTURE.md) | **Español**

---

## 1. Arquitectura modular sin dependencias externas

`@co-company/logger` separa el motor central de logging de sus transportes, la capa de redacción de seguridad, el contexto asíncrono y los adaptadores opcionales para frameworks:

```text
packages/logger/
├── src/
│   ├── index.ts                 # Exportaciones públicas del núcleo
│   ├── types.ts                 # Interfaces estrictas y LogEntry tipado con Temporal
│   ├── levels.ts                # Niveles numéricos TRACE..FATAL + SILENT
│   ├── time.ts                  # Helpers puros de timestamps y duración con TC39 Temporal
│   ├── config.ts                # Resolución de configuración por entorno (dev/test/prod)
│   ├── core/logger.ts           # Motor Logger, .child(), .startTimer()
│   ├── context/                 # Contexto AsyncLocalStorage por petición/traza
│   ├── security/                # Redacción por clave/patrón, sanitización de URLs y CRLF
│   ├── serialization/           # Serializador seguro para Error/BigInt/Map/Set/ciclos
│   ├── formatters/              # Consola ANSI pretty y JSON (standard/gcp/otel)
│   ├── transports/              # Console, Stream, File, RotatingFile, Memory, Callback
│   └── adapters/                # Adaptadores opcionales Express, NestJS, Fastify, Koa, Hono, Compat
└── tests/                       # Suite nativa con node:test en Node.js >=26
```

---

## 2. Contrato temporal exclusivo con Temporal API

- Todos los timestamps `LogEntry.timestamp` se generan con `Temporal.Now.instant()`.
- Los timestamps locales de consola utilizan `Temporal.Now.zonedDateTimeISO()`.
- `logger.startTimer()` y los adaptadores HTTP calculan duraciones mediante `Temporal.Now.instant().since(startedAt).total({ unit: 'milliseconds' })`.
- No existe ninguna llamada a `Date`, `new Date()` ni `Date.now()` en todo el paquete.
- Requiere `Node.js >= 26.0.0` (`engines.node: ">=26.0.0"`).

---

## 3. Presets por entorno

| Entorno | Nivel por defecto | Formato por defecto | Colores | Stack traces |
| --- | --- | --- | --- | --- |
| `development` | `debug` | `pretty` | `auto` (TTY + `!NO_COLOR`) | Activos |
| `test` | `silent` | `json` | `false` | Activos |
| `production` | `info` | `json` | `false` | Activos |

---

## 4. Seguridad y redacción automática

La redacción se ejecuta **antes del formateo y del envío a transportes** en cada entrada de log:
1. **Claves y patrones sensibles:** redacta contraseñas, tokens, claves API, JWTs, secretos, cookies, cabeceras de autorización, tarjetas, claves privadas y cadenas de conexión.
2. **Limpieza de secretos embebidos:** enmascara tokens `Bearer ...`, cadenas JWT (`eyJ...`) y credenciales incrustadas en URLs (`postgres://user:pass@host`, `redis://:pass@host`).
3. **Limpieza de query strings:** redacta parámetros sensibles (`token`, `access_token`, `key`, `secret`, `pass`, `auth`, `signature`).
4. **Protección contra *log forging*:** neutraliza saltos CR/LF y secuencias ANSI inyectadas en entradas no confiables.
5. **Serialización segura de errores y ciclos:** conserva `name`, `message`, `stack`, `code`, `statusCode`, `cause` y `AggregateError.errors`, rompiendo referencias circulares y aplicando límites de profundidad y tamaño.

---

## 5. Filosofía de integraciones con frameworks

Todos los adaptadores (`express`, `nestjs`, `fastify`, `koa`, `hono`) usan **interfaces estructurales de TypeScript** y declaran los frameworks exclusivamente en `peerDependencies` opcionales (`peerDependenciesMeta.*.optional: true`). Los consumidores cargan únicamente el subpath que importan.
