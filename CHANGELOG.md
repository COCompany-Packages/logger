# Changelog — `@co-company/logger`

> **Language:** **English** | [Español](./CHANGELOG.es.md)

All automated npm releases and changes for `@co-company/logger` are recorded in this file.

<!-- releases -->

## [Unreleased]

### Package Architecture

- Core structured `CoLogger` engine (zero `node:*` imports) shared across Node.js and browser runtimes with `setLevel()`, `setTransports()`, and `silence()` controls.
- Browser-safe entrypoint `@co-company/logger/browser` (`createBrowserLogger`, `BrowserConsoleTransport`, default browser logger controls).
- Angular `>=22.0.0 <24.0.0` DI adapter `@co-company/logger/angular` (`CO_LOGGER_TOKEN`, `provideCoLogger`, `createAngularLogger`).
- Quality gates: Vitest test suite, ESLint (`no-console: "error"`), and TypeDoc API documentation (`npm run docs:api`).
