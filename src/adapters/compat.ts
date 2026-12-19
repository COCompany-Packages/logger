import type { Logger, LogMeta } from "../types.js";

/**
 * Compatibility interface matching the Media Server's existing `Logger` contract
 * (`debug`, `info`, `warn`, `error`) for zero-friction progressive adoption.
 */
export interface LegacyMediaLogger {
    debug(message: string, context?: Record<string, unknown>): void;
    info(message: string, context?: Record<string, unknown>): void;
    warn(message: string, context?: Record<string, unknown>): void;
    error(message: string, context?: Record<string, unknown>): void;
}

export function createLegacyMediaLogger(logger: Logger): LegacyMediaLogger {
    return {
        debug: (message, context) => logger.debug(message, context),
        info: (message, context) => logger.info(message, context),
        warn: (message, context) => logger.warn(message, context),
        error: (message, context) => logger.error(message, context),
    };
}

/**
 * Compatibility interface matching the API's Pino calling conventions:
 * - `logger.info("message")`
 * - `logger.info({ field: 1 }, "message")`
 * - `logger.error({ err }, "message")`
 * - `logger.child({ module: "..." })` (now preserving AsyncLocalStorage context!)
 */
export interface PinoCompatLogger {
    trace(objOrMsg: LogMeta | string, msg?: string): void;
    debug(objOrMsg: LogMeta | string, msg?: string): void;
    info(objOrMsg: LogMeta | string, msg?: string): void;
    warn(objOrMsg: LogMeta | string, msg?: string): void;
    error(objOrMsg: LogMeta | string, msg?: string): void;
    fatal(objOrMsg: LogMeta | string, msg?: string): void;
    child(bindings: LogMeta): PinoCompatLogger;
}

export function createPinoCompatLogger(logger: Logger): PinoCompatLogger {
    const invoke =
        (level: "trace" | "debug" | "info" | "warn" | "error" | "fatal") =>
        (objOrMsg: LogMeta | string, msg?: string): void => {
            if (typeof objOrMsg === "string") {
                logger[level](objOrMsg);
            } else {
                logger[level](objOrMsg, msg ?? "");
            }
        };

    return {
        trace: invoke("trace"),
        debug: invoke("debug"),
        info: invoke("info"),
        warn: invoke("warn"),
        error: invoke("error"),
        fatal: invoke("fatal"),
        child: (bindings: LogMeta) => createPinoCompatLogger(logger.child(bindings)),
    };
}
