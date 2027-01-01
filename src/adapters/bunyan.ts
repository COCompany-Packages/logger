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
    normalizeExternalLogArgs,
    type ExternalTransportMetadataOptions,
} from "./external-shared.js";

/**
 * Structural Bunyan logger contract requiring zero runtime `bunyan` dependency.
 */
export interface BunyanLoggerLike {
    trace(objOrMsg: LogMeta | Error | string, msg?: string, ...args: unknown[]): void;
    debug(objOrMsg: LogMeta | Error | string, msg?: string, ...args: unknown[]): void;
    info(objOrMsg: LogMeta | Error | string, msg?: string, ...args: unknown[]): void;
    warn(objOrMsg: LogMeta | Error | string, msg?: string, ...args: unknown[]): void;
    error(objOrMsg: LogMeta | Error | string, msg?: string, ...args: unknown[]): void;
    fatal(objOrMsg: LogMeta | Error | string, msg?: string, ...args: unknown[]): void;
    child?(options: LogMeta): BunyanLoggerLike;
    level?(value?: LogLevelWithSilent | number): LogLevelWithSilent | number;
}

export interface BunyanTransportOptions extends ExternalTransportMetadataOptions {
    readonly bunyan: BunyanLoggerLike;
    readonly name?: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
}

/**
 * `LogTransport` that forwards sanitized `@co-company/logger` records to a Bunyan logger instance.
 */
export class BunyanTransport implements LogTransport {
    readonly name: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    private readonly bunyan: BunyanLoggerLike;
    private readonly metaOptions: ExternalTransportMetadataOptions;

    constructor(options: BunyanTransportOptions) {
        this.name = options.name ?? "bunyan";
        this.bunyan = options.bunyan;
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
            this.bunyan[record.level](payload, record.message);
        } else {
            this.bunyan[record.level](record.message);
        }
    }
}

export function createBunyanTransport(options: BunyanTransportOptions): BunyanTransport {
    return new BunyanTransport(options);
}

export interface BunyanBridgeLogger extends BunyanLoggerLike {
    child(options: LogMeta): BunyanBridgeLogger;
    level(value?: LogLevelWithSilent | number): LogLevelWithSilent;
}

function mapBunyanNumericLevel(num: number): LogLevelWithSilent {
    if (num <= 10) return "trace";
    if (num <= 20) return "debug";
    if (num <= 30) return "info";
    if (num <= 40) return "warn";
    if (num <= 50) return "error";
    if (num <= 60) return "fatal";
    return "silent";
}

/**
 * Wraps a `@co-company/logger` instance in a Bunyan-compatible interface.
 */
export function asBunyanLogger(target: Logger): BunyanBridgeLogger {
    const dispatch =
        (level: LogLevel) =>
        (first: LogMeta | Error | string, second?: string): void => {
            const parsed = normalizeExternalLogArgs(first, second);
            if (parsed.error) {
                target[level](parsed.error, parsed.message);
            } else if (parsed.meta) {
                target[level](parsed.meta, parsed.message);
            } else {
                target[level](parsed.message);
            }
        };

    return {
        trace: dispatch("trace"),
        debug: dispatch("debug"),
        info: dispatch("info"),
        warn: dispatch("warn"),
        error: dispatch("error"),
        fatal: dispatch("fatal"),
        child: (options: LogMeta) => asBunyanLogger(target.child(options)),
        level: (value?: LogLevelWithSilent | number): LogLevelWithSilent => {
            if (typeof value === "number") {
                target.setLevel(mapBunyanNumericLevel(value));
            } else if (value !== undefined) {
                target.setLevel(value);
            }
            return target.level;
        },
    };
}

export const createBunyanBridge = asBunyanLogger;
