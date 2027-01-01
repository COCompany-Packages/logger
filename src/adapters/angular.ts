/**
 * `@co-company/logger/angular` — Lightweight Angular >= 22 (<24) DI adapter built
 * on top of `@co-company/logger/browser` (zero `node:*` imports, zero hard runtime
 * coupling to `@angular/core`).
 */
import {
    browserLogger,
    createBrowserLogger,
    isBrowserLoggerConfigured,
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
    const hasCustomOptions = Object.keys(options).length > 0;
    if (!hasCustomOptions && isBrowserLoggerConfigured()) {
        return browserLogger;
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
    asBunyanLogger,
    BunyanTransport,
    createBunyanBridge,
    createBunyanTransport,
    type BunyanBridgeLogger,
    type BunyanLoggerLike,
    type BunyanTransportOptions,
} from "./bunyan.js";
export {
    asConsolaLogger,
    ConsolaTransport,
    createConsolaBridge,
    createConsolaTransport,
    type ConsolaBridgeLogger,
    type ConsolaLike,
    type ConsolaTransportOptions,
} from "./consola.js";
export {
    asLog4jsLogger,
    createLog4jsBridge,
    createLog4jsTransport,
    Log4jsTransport,
    type Log4jsBridgeLogger,
    type Log4jsLoggerLike,
    type Log4jsTransportOptions,
} from "./log4js.js";
export {
    asOtelLogger,
    createOtelBridge,
    createOtelTransport,
    OtelTransport,
    type OtelLoggerLike,
    type OtelLogRecordLike,
    type OtelTransportOptions,
} from "./otel.js";
export {
    asPinoLogger,
    createPinoBridge,
    createPinoTransport,
    PinoTransport,
    type PinoBridgeLogger,
    type PinoLoggerLike,
    type PinoTransportOptions,
} from "./pino.js";
export {
    asWinstonLogger,
    createWinstonBridge,
    createWinstonTransport,
    WinstonTransport,
    type WinstonBridgeLogger,
    type WinstonLoggerLike,
    type WinstonTransportOptions,
} from "./winston.js";

export {
    browserLogger,
    BrowserConsoleTransport,
    CallbackTransport,
    configureBrowserLogger,
    configureDefaultBrowserLogger,
    createBrowserLogger,
    createLogInterceptor,
    getBrowserLogger,
    getDefaultBrowserLogger,
    isBrowserLoggerConfigured,
    logger,
    MemoryTransport,
    resetBrowserLogger,
    resetDefaultBrowserLogger,
    silenceBrowserLogger,
    silenceDefaultBrowserLogger,
    type BrowserLoggerConfig,
    type LogInterceptor,
    type LogInterceptorDisposer,
    type LogInterceptorMatcher,
    type Logger,
} from "../browser/index.js";
