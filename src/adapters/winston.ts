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
 * Structural Winston logger contract requiring zero runtime `winston` dependency.
 */
export interface WinstonLoggerLike {
    log(level: string, message: string, meta?: LogMeta): unknown;
    log(infoObject: { readonly level: string; readonly message: string; readonly [key: string]: unknown }): unknown;
    silly?(message: string, meta?: LogMeta): unknown;
    debug?(message: string, meta?: LogMeta): unknown;
    verbose?(message: string, meta?: LogMeta): unknown;
    http?(message: string, meta?: LogMeta): unknown;
    info?(message: string, meta?: LogMeta): unknown;
    warn?(message: string, meta?: LogMeta): unknown;
    error?(message: string, meta?: LogMeta): unknown;
    child?(defaultMeta: LogMeta): WinstonLoggerLike;
    close?(): unknown;
    end?(): unknown;
}

const DEFAULT_WINSTON_LEVEL_MAP: Readonly<Record<LogLevel, string>> = {
    trace: "silly",
    debug: "debug",
    info: "info",
    warn: "warn",
    error: "error",
    fatal: "error",
};

export interface WinstonTransportOptions extends ExternalTransportMetadataOptions {
    readonly winston: WinstonLoggerLike;
    readonly name?: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    /** Optional custom level mapping from `@co-company/logger` levels to Winston levels. */
    readonly levelMap?: Partial<Readonly<Record<LogLevel, string>>>;
}

/**
 * `LogTransport` that forwards sanitized `@co-company/logger` records to a Winston logger instance.
 */
export class WinstonTransport implements LogTransport {
    readonly name: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    private readonly winston: WinstonLoggerLike;
    private readonly levelMap: Readonly<Record<LogLevel, string>>;
    private readonly metaOptions: ExternalTransportMetadataOptions;

    constructor(options: WinstonTransportOptions) {
        this.name = options.name ?? "winston";
        this.winston = options.winston;
        this.levelMap = { ...DEFAULT_WINSTON_LEVEL_MAP, ...(options.levelMap ?? {}) };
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
        const level = this.levelMap[record.level];
        const payload = buildExternalPayload(record, this.metaOptions);
        if (record.level === "fatal" && this.metaOptions.includeMetadata !== false) {
            payload["fatal"] = true;
        }
        this.winston.log(level, record.message, payload);
    }

    close(): void {
        if (typeof this.winston.close === "function") {
            this.winston.close();
        } else if (typeof this.winston.end === "function") {
            this.winston.end();
        }
    }
}

export function createWinstonTransport(options: WinstonTransportOptions): WinstonTransport {
    return new WinstonTransport(options);
}

function mapWinstonLevelToCoLevel(level: string): LogLevel {
    const normalized = level.trim().toLowerCase();
    switch (normalized) {
        case "silly":
        case "trace":
            return "trace";
        case "debug":
        case "verbose":
            return "debug";
        case "http":
        case "info":
            return "info";
        case "warn":
        case "warning":
            return "warn";
        case "fatal":
        case "emerg":
        case "alert":
        case "crit":
            return "fatal";
        default:
            return "error";
    }
}

/**
 * Winston-compatible logger facade backed by a `@co-company/logger` instance.
 */
export interface WinstonBridgeLogger extends WinstonLoggerLike {
    silly(message: string, meta?: LogMeta): void;
    debug(message: string, meta?: LogMeta): void;
    verbose(message: string, meta?: LogMeta): void;
    http(message: string, meta?: LogMeta): void;
    info(message: string, meta?: LogMeta): void;
    warn(message: string, meta?: LogMeta): void;
    error(message: string, meta?: LogMeta): void;
    child(defaultMeta: LogMeta): WinstonBridgeLogger;
}

/**
 * Wraps a `@co-company/logger` instance in a Winston-compatible interface.
 */
export function asWinstonLogger(target: Logger): WinstonBridgeLogger {
    const log = (
        levelOrObj: string | { readonly level: string; readonly message: string; readonly [key: string]: unknown },
        message?: string,
        meta?: LogMeta,
    ): void => {
        if (typeof levelOrObj === "string") {
            const coLevel = mapWinstonLevelToCoLevel(levelOrObj);
            if (meta) {
                target[coLevel](message ?? "", meta);
            } else {
                target[coLevel](message ?? "");
            }
            return;
        }
        const { level, message: objMsg, ...rest } = levelOrObj;
        const coLevel = mapWinstonLevelToCoLevel(level);
        if (Object.keys(rest).length > 0) {
            target[coLevel](objMsg, rest);
        } else {
            target[coLevel](objMsg);
        }
    };

    return {
        log,
        silly: (msg, meta) => (meta ? target.trace(msg, meta) : target.trace(msg)),
        debug: (msg, meta) => (meta ? target.debug(msg, meta) : target.debug(msg)),
        verbose: (msg, meta) => (meta ? target.debug(msg, meta) : target.debug(msg)),
        http: (msg, meta) => (meta ? target.info(msg, meta) : target.info(msg)),
        info: (msg, meta) => (meta ? target.info(msg, meta) : target.info(msg)),
        warn: (msg, meta) => (meta ? target.warn(msg, meta) : target.warn(msg)),
        error: (msg, meta) => (meta ? target.error(msg, meta) : target.error(msg)),
        child: (defaultMeta: LogMeta) => asWinstonLogger(target.child(defaultMeta)),
        close: () => {
            void target.close();
        },
    };
}

export const createWinstonBridge = asWinstonLogger;
