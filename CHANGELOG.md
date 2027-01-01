# Changelog — `@co-company/logger`

> **Language:** **English** | [Español](./CHANGELOG.es.md)

All automated npm releases and changes for `@co-company/logger` are recorded in this file.

<!-- releases -->

## [v1.4.0] - 2027-01-01

- **npm package:** [`@co-company/logger@1.4.0`](https://www.npmjs.com/package/@co-company/logger/v/1.4.0)
- **Published at (UTC):** `2027-01-01T01:15:31.916312988Z`
- **Release type:** `minor` | **Pipeline:** GitHub Actions | **Commit:** `32523f7`

### Features
- feat: docs and adapters loggers (`32523f7`)

## [v1.3.1] - 2026-12-27

- **npm package:** [`@co-company/logger@1.3.1`](https://www.npmjs.com/package/@co-company/logger/v/1.3.1)
- **Published at (UTC):** `2026-12-27T23:29:05.045388916Z`
- **Release type:** `patch` | **Pipeline:** GitHub Actions | **Commit:** `f808de5`

### Fixes
- fix: bugs (`f808de5`)

## [v1.3.0] - 2026-12-26

- **npm package:** [`@co-company/logger@1.3.0`](https://www.npmjs.com/package/@co-company/logger/v/1.3.0)
- **Published at (UTC):** `2026-12-26T20:49:33.472447998Z`
- **Release type:** `minor` | **Pipeline:** GitHub Actions | **Commit:** `dd186fc`

### Features
- feat: logger global object, interceptors add and adapters update (`003e473`)

### Maintenance & Other Changes
- Merge branch 'main' of https://github.com/COCompany-Packages/logger (`dd186fc`)

## [v1.2.1] - 2026-12-24

- **npm package:** [`@co-company/logger@1.2.1`](https://www.npmjs.com/package/@co-company/logger/v/1.2.1)
- **Published at (UTC):** `2026-12-24T20:30:30.457718018Z`
- **Release type:** `patch` | **Pipeline:** GitHub Actions | **Commit:** `753a608`

### Maintenance & Other Changes
- Merge branch 'main' of https://github.com/COCompany-Packages/logger (`753a608`)
- docs: documentation for any functions (`25d654e`)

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
