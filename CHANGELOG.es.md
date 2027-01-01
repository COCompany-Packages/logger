# Registro de Cambios — `@co-company/logger`

> **Idioma:** [English](./CHANGELOG.md) | **Español**

Todas las publicaciones automáticas en npm y cambios de `@co-company/logger` se registran en este archivo.

<!-- releases -->

## [v1.4.0] - 2027-01-01

- **Paquete npm:** [`@co-company/logger@1.4.0`](https://www.npmjs.com/package/@co-company/logger/v/1.4.0)
- **Publicado en (UTC):** `2027-01-01T01:15:31.916312988Z`
- **Tipo de versión:** `minor` | **Pipeline:** GitHub Actions | **Commit:** `32523f7`

### Nuevas funcionalidades
- feat: docs and adapters loggers (`32523f7`)

## [v1.3.1] - 2026-12-27

- **Paquete npm:** [`@co-company/logger@1.3.1`](https://www.npmjs.com/package/@co-company/logger/v/1.3.1)
- **Publicado en (UTC):** `2026-12-27T23:29:05.045388916Z`
- **Tipo de versión:** `patch` | **Pipeline:** GitHub Actions | **Commit:** `f808de5`

### Correcciones
- fix: bugs (`f808de5`)

## [v1.3.0] - 2026-12-26

- **Paquete npm:** [`@co-company/logger@1.3.0`](https://www.npmjs.com/package/@co-company/logger/v/1.3.0)
- **Publicado en (UTC):** `2026-12-26T20:49:33.472447998Z`
- **Tipo de versión:** `minor` | **Pipeline:** GitHub Actions | **Commit:** `dd186fc`

### Nuevas funcionalidades
- feat: logger global object, interceptors add and adapters update (`003e473`)

### Mantenimiento y otros cambios
- Merge branch 'main' of https://github.com/COCompany-Packages/logger (`dd186fc`)

## [v1.2.1] - 2026-12-24

- **Paquete npm:** [`@co-company/logger@1.2.1`](https://www.npmjs.com/package/@co-company/logger/v/1.2.1)
- **Publicado en (UTC):** `2026-12-24T20:30:30.457718018Z`
- **Tipo de versión:** `patch` | **Pipeline:** GitHub Actions | **Commit:** `753a608`

### Mantenimiento y otros cambios
- Merge branch 'main' of https://github.com/COCompany-Packages/logger (`753a608`)
- docs: documentation for any functions (`25d654e`)

## [v1.2.0] - 2026-12-23

- **Paquete npm:** [`@co-company/logger@1.2.0`](https://www.npmjs.com/package/@co-company/logger/v/1.2.0)
- **Publicado en (UTC):** `2026-12-23T19:23:31.444233887Z`
- **Tipo de versión:** `minor` | **Pipeline:** GitHub Actions | **Commit:** `0c04042`

### Nuevas funcionalidades
- feat: integration (`0c04042`)
- feat: integration (`9d25fd7`)

## [Sin publicar]

### Arquitectura del paquete

- Motor estructurado `CoLogger` sin imports `node:*` compartido entre Node.js y navegador, con controles externos `setLevel()`, `setTransports()` y `silence()`.
- Entrypoint de navegador `@co-company/logger/browser` (`createBrowserLogger`, `BrowserConsoleTransport` y configuración/silenciamiento global).
- Adaptador Angular `>=22.0.0 <24.0.0` en `@co-company/logger/angular` (`CO_LOGGER_TOKEN`, `provideCoLogger`, `createAngularLogger`).
- Controles de calidad: pruebas con Vitest, ESLint (`no-console: "error"`) y documentación API con TypeDoc (`npm run docs:api`).
