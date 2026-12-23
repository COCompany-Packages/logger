# Registro de Cambios — `@co-company/logger`

> **Idioma:** [English](./CHANGELOG.md) | **Español**

Todas las publicaciones automáticas en npm y cambios de `@co-company/logger` se registran en este archivo.

<!-- releases -->

## [Sin publicar]

### Arquitectura del paquete

- Motor estructurado `CoLogger` sin imports `node:*` compartido entre Node.js y navegador, con controles externos `setLevel()`, `setTransports()` y `silence()`.
- Entrypoint de navegador `@co-company/logger/browser` (`createBrowserLogger`, `BrowserConsoleTransport` y configuración/silenciamiento global).
- Adaptador Angular `>=22.0.0 <24.0.0` en `@co-company/logger/angular` (`CO_LOGGER_TOKEN`, `provideCoLogger`, `createAngularLogger`).
- Controles de calidad: pruebas con Vitest, ESLint (`no-console: "error"`) y documentación API con TypeDoc (`npm run docs:api`).
