/**
 * `@co-company/logger/angular` — Lightweight Angular >= 22 (<24) DI adapter built
 * on top of `@co-company/logger/browser` (zero `node:*` imports, zero hard runtime
 * coupling to `@angular/core`).
 */
import {
    createBrowserLogger,
    type BrowserLoggerConfig,
    type Logger,
} from "../browser/index.js";

/**
 * Injection token key compatible with Angular DI providers (`provideCoLogger`).
 */
export const CO_LOGGER_TOKEN = Symbol.for("@co-company/logger/angular");

/**
 * Structural Angular `ValueProvider` shape so `provideCoLogger(...)` can be passed
 * directly inside `bootstrapApplication(App, { providers: [provideCoLogger(...)] })`
 * in Angular >= 22 (<24) applications without requiring `@angular/core` at bundle time.
 */
export interface AngularValueProvider<T> {
    readonly provide: symbol;
    readonly useValue: T;
}

export interface AngularLoggerOptions extends BrowserLoggerConfig {
    /** Reuse an existing pre-configured `Logger` instance instead of creating a new one. */
    readonly instance?: Logger;
}

/**
 * Creates a browser-safe `@co-company/logger` instance tailored for Angular applications.
 */
export function createAngularLogger(options: AngularLoggerOptions = {}): Logger {
    if (options.instance) {
        return options.instance;
    }
    return createBrowserLogger({
        service: "angular-app",
        ...options,
    });
}

/**
 * Returns Angular DI provider definitions registering a configurable/silenciable
 * `@co-company/logger` instance under `CO_LOGGER_TOKEN`.
 */
export function provideCoLogger(
    options: AngularLoggerOptions = {},
): readonly [AngularValueProvider<Logger>] {
    const logger = createAngularLogger(options);
    return [{ provide: CO_LOGGER_TOKEN, useValue: logger }] as const;
}

export {
    BrowserConsoleTransport,
    CallbackTransport,
    MemoryTransport,
    createBrowserLogger,
    configureDefaultBrowserLogger,
    getDefaultBrowserLogger,
    silenceDefaultBrowserLogger,
    type BrowserLoggerConfig,
    type Logger,
} from "../browser/index.js";
