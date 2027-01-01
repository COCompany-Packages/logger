import type {
    LogFormatter,
    Logger,
    LogLevel,
    LogLevelWithSilent,
    LogMeta,
    LogOutputFormat,
    LogRecord,
    LogTransport,
} from "../types.js";
import {
    buildExternalPayload,
    type ExternalTransportMetadataOptions,
} from "./external-shared.js";

/**
 * Structural Log4js logger contract requiring zero runtime `log4js` dependency.
 */
export interface Log4jsLoggerLike {
    level?: string;
    trace(message: unknown, ...args: unknown[]): void;
    debug(message: unknown, ...args: unknown[]): void;
    info(message: unknown, ...args: unknown[]): void;
    warn(message: unknown, ...args: unknown[]): void;
    error(message: unknown, ...args: unknown[]): void;
    fatal(message: unknown, ...args: unknown[]): void;
    mark?(message: unknown, ...args: unknown[]): void;
}

export interface Log4jsTransportOptions extends ExternalTransportMetadataOptions {
    readonly log4js: Log4jsLoggerLike;
    readonly name?: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
}

/**
 * `LogTransport` that forwards sanitized `@co-company/logger` records to a Log4js logger instance.
 */
export class Log4jsTransport implements LogTransport {
    readonly name: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    private readonly log4js: Log4jsLoggerLike;
    private readonly metaOptions: ExternalTransportMetadataOptions;

    constructor(options: Log4jsTransportOptions) {
        this.name = options.name ?? "log4js";
        this.log4js = options.log4js;
        this.metaOptions = {
            ...(options.includeMetadata !== undefined
                ? { includeMetadata: options.includeMetadata }
                : {}),
            ...(options.includeTimestamp !== undefined
                ? { includeTimestamp: options.includeTimestamp }
                : {}),
        };
        if (options.minLevel !== undefined) this.minLevel = options.minLevel;
        if (options.format !== undefined) this.format = options.format;
    }

    write(record: LogRecord): void {
        const payload = buildExternalPayload(record, this.metaOptions);
        if (Object.keys(payload).length > 0) {
            this.log4js[record.level](record.message, payload);
        } else {
            this.log4js[record.level](record.message);
        }
    }
}

export function createLog4jsTransport(options: Log4jsTransportOptions): Log4jsTransport {
    return new Log4jsTransport(options);
}

export interface Log4jsBridgeLogger extends Log4jsLoggerLike {
    level: LogLevelWithSilent;
    mark(message: unknown, ...args: unknown[]): void;
}

/**
 * Wraps a `@co-company/logger` instance in a Log4js-compatible interface.
 */
export function asLog4jsLogger(target: Logger): Log4jsBridgeLogger {
    const dispatch =
        (level: LogLevel) =>
        (first: unknown, ...rest: unknown[]): void => {
            if (first instanceof Error) {
                const msg = typeof rest[0] === "string" ? rest[0] : first.message;
                target[level](first, msg);
                return;
            }
            const message = typeof first === "string" ? first : String(first ?? "");
            if (rest.length === 1 && rest[0] && typeof rest[0] === "object" && !Array.isArray(rest[0])) {
                target[level](message, rest[0] as LogMeta);
            } else if (rest.length > 0) {
                target[level](message, { args: rest });
            } else {
                target[level](message);
            }
        };

    return {
        get level(): LogLevelWithSilent {
            return target.level;
        },
        set level(next: LogLevelWithSilent) {
            target.setLevel(next);
        },
        trace: dispatch("trace"),
        debug: dispatch("debug"),
        info: dispatch("info"),
        warn: dispatch("warn"),
        error: dispatch("error"),
        fatal: dispatch("fatal"),
        mark: dispatch("info"),
    };
}

export const createLog4jsBridge = asLog4jsLogger;
