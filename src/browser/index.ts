/**
 * `@co-company/logger/browser` — Zero-Node-dependency logger entrypoint for browsers,
 * Web Workers, SSR, and Angular >= 22 applications.
 */
import { ENVIRONMENT_PRESETS } from "../config/env.js";
import { CoLogger, type SharedRuntime } from "../core/co-logger.js";
import { createJsonFormatter } from "../formatters/json.js";
import { createPrettyFormatter } from "../formatters/pretty.js";
import { createRedactor } from "../security/redactor.js";
import { resolveSerializationOptions } from "../serialization/serializer.js";
import { BrowserConsoleTransport, type BrowserConsoleSink, type BrowserConsoleTransportOptions } from "../transports/browser.js";
import { CallbackTransport, type CallbackTransportOptions } from "../transports/callback.js";
import { MemoryTransport, type MemoryLogEntry, type MemoryTransportOptions } from "../transports/memory.js";
import type {
    LogEnvironment,
    LogFormatter,
    Logger,
    LoggerConfig,
    LogLevel,
    LogLevelWithSilent,
    LogMeta,
    LogOutputFormat,
    LogRecord,
    LogTransport,
} from "../types.js";

export type BrowserLoggerConfig = Omit<LoggerConfig, "includeHostMetadata"> & {
    /** Convenience custom console sink when using the default `BrowserConsoleTransport`. */
    readonly sink?: BrowserConsoleSink;
    /** Pass structured context/error as extra DevTools arguments (default: false). */
    readonly passStructuredMeta?: boolean;
};

/**
 * Creates a browser-safe structured logger with redaction, TC39 `Temporal` timestamps,
 * external level/silence control, and pluggable transports.
 */
export function createBrowserLogger(config: BrowserLoggerConfig = {}): Logger {
    const environment: LogEnvironment = config.environment ?? "development";
    const envPreset = ENVIRONMENT_PRESETS[environment];
    const jsonPreset = config.jsonPreset ?? "standard";

    const prettyFormatter = createPrettyFormatter({
        colors: config.colors ?? false,
    });
    const jsonFormatter = createJsonFormatter({ preset: jsonPreset });

    let defaultFormatter: LogFormatter;
    if (config.format && typeof config.format === "object") {
        defaultFormatter = config.format;
    } else if (config.format === "json") {
        defaultFormatter = jsonFormatter;
    } else {
        defaultFormatter = prettyFormatter;
    }

    const transports: readonly LogTransport[] =
        config.transports && config.transports.length > 0
            ? config.transports
            : [
                  new BrowserConsoleTransport({
                      ...(config.sink !== undefined ? { sink: config.sink } : {}),
                      ...(config.passStructuredMeta !== undefined
                          ? { passStructuredMeta: config.passStructuredMeta }
                          : {}),
                  }),
              ];

    const runtime: SharedRuntime = {
        project: config.project,
        version: config.version,
        environment,
        includeHostMetadata: false,
        pid: undefined,
        hostname: undefined,
        timestamp: config.timestamp ?? (config.format === "json" ? "iso" : "time"),
        jsonPreset,
        defaultFormatter,
        prettyFormatter,
        jsonFormatter,
        redactor: createRedactor(config.redaction),
        serialization: resolveSerializationOptions(config.serialization, envPreset.includeStack),
        transports,
        contextStore: config.contextStore === false ? undefined : config.contextStore,
        clock: config.clock ?? (() => Temporal.Now.instant()),
        onTransportError: config.onTransportError ?? (() => undefined),
        level: config.level ?? envPreset.level,
    };

    return new CoLogger(runtime, {
        service: config.service,
        module: config.module,
        bindings: config.defaultContext,
    });
}

let defaultBrowserLogger: Logger | null = null;

/**
 * Returns the shared browser logger instance (configurable or silenciable externally).
 */
export function getDefaultBrowserLogger(): Logger {
    if (!defaultBrowserLogger) {
        defaultBrowserLogger = createBrowserLogger({ level: "warn" });
    }
    return defaultBrowserLogger;
}

/**
 * Configures or replaces the shared browser logger instance.
 */
export function configureDefaultBrowserLogger(config: BrowserLoggerConfig | Logger): Logger {
    defaultBrowserLogger =
        typeof (config as Logger).info === "function"
            ? (config as Logger)
            : createBrowserLogger(config as BrowserLoggerConfig);
    return defaultBrowserLogger;
}

/**
 * Silences the shared browser logger immediately.
 */
export function silenceDefaultBrowserLogger(): void {
    getDefaultBrowserLogger().silence();
}

export {
    BrowserConsoleTransport,
    CallbackTransport,
    CoLogger,
    createJsonFormatter,
    createPrettyFormatter,
    createRedactor,
    MemoryTransport,
    type BrowserConsoleSink,
    type BrowserConsoleTransportOptions,
    type CallbackTransportOptions,
    type LogEnvironment,
    type LogFormatter,
    type Logger,
    type LoggerConfig,
    type LogLevel,
    type LogLevelWithSilent,
    type LogMeta,
    type LogOutputFormat,
    type LogRecord,
    type LogTransport,
    type MemoryLogEntry,
    type MemoryTransportOptions,
};
