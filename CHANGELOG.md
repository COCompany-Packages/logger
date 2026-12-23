# Changelog — `@co-company/logger`

> **Language:** **English** | [Español](./CHANGELOG.es.md)

All automated npm releases and changes for `@co-company/logger` are recorded in this file.

<!-- releases -->

## [v1.2.0] - 2026-12-23

- **npm package:** [`@co-company/logger@1.2.0`](https://www.npmjs.com/package/@co-company/logger/v/1.2.0)
- **Published at (UTC):** `2026-12-23T19:23:31.444233887Z`
- **Release type:** `minor` | **Pipeline:** GitHub Actions | **Commit:** `0c04042`

### Features
- feat: integration (`0c04042`)
- feat: integration (`9d25fd7`)

## [Unreleased]

### Package Architecture

- Core structured `CoLogger` engine (zero `node:*` imports) shared across Node.js and browser runtimes with `setLevel()`, `setTransports()`, and `silence()` controls.
- Browser-safe entrypoint `@co-company/logger/browser` (`createBrowserLogger`, `BrowserConsoleTransport`, default browser logger controls).
- Angular `>=22.0.0 <24.0.0` DI adapter `@co-company/logger/angular` (`CO_LOGGER_TOKEN`, `provideCoLogger`, `createAngularLogger`).
- Quality gates: Vitest test suite, ESLint (`no-console: "error"`), and TypeDoc API documentation (`npm run docs:api`).
