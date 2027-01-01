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
 * Structural Pino logger contract requiring zero runtime `pino` dependency.
 */
export interface PinoLoggerLike {
    level?: string;
    trace(objOrMsg: LogMeta | Error | string, msg?: string, ...args: unknown[]): void;
    debug(objOrMsg: LogMeta | Error | string, msg?: string, ...args: unknown[]): void;
    info(objOrMsg: LogMeta | Error | string, msg?: string, ...args: unknown[]): void;
    warn(objOrMsg: LogMeta | Error | string, msg?: string, ...args: unknown[]): void;
    error(objOrMsg: LogMeta | Error | string, msg?: string, ...args: unknown[]): void;
    fatal(objOrMsg: LogMeta | Error | string, msg?: string, ...args: unknown[]): void;
    silent?(...args: unknown[]): void;
    child?(bindings: LogMeta): PinoLoggerLike;
    flush?(cb?: (err?: Error) => void): void;
}

export interface PinoTransportOptions extends ExternalTransportMetadataOptions {
    readonly pino: PinoLoggerLike;
    readonly name?: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
}

/**
 * `LogTransport` that forwards sanitized `@co-company/logger` records to an existing Pino instance.
 */
export class PinoTransport implements LogTransport {
    readonly name: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    private readonly pino: PinoLoggerLike;
    private readonly metaOptions: ExternalTransportMetadataOptions;

    constructor(options: PinoTransportOptions) {
        this.name = options.name ?? "pino";
        this.pino = options.pino;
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
        const hasPayload = Object.keys(payload).length > 0;
        if (hasPayload) {
            this.pino[record.level](payload, record.message);
        } else {
            this.pino[record.level](record.message);
        }
    }

    flush(): Promise<void> {
        if (typeof this.pino.flush !== "function") {
            return Promise.resolve();
        }
        return new Promise<void>((resolve) => {
            try {
                if (this.pino.flush!.length > 0) {
                    this.pino.flush!(() => resolve());
                } else {
                    this.pino.flush!();
                    resolve();
                }
            } catch {
                resolve();
            }
        });
    }
}

export function createPinoTransport(options: PinoTransportOptions): PinoTransport {
    return new PinoTransport(options);
}

/**
 * Pino-compatible logger facade backed by a `@co-company/logger` instance.
 * Ideal for Fastify (`loggerInstance`), BullMQ, or libraries expecting a Pino logger.
 */
export interface PinoBridgeLogger extends PinoLoggerLike {
    level: LogLevelWithSilent;
    silent(): void;
    child(bindings: LogMeta): PinoBridgeLogger;
    isLevelEnabled(level: LogLevel): boolean;
}

/**
 * Wraps a `@co-company/logger` instance in a Pino-compatible interface.
 */
export function asPinoLogger(target: Logger): PinoBridgeLogger {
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
        silent: () => {
            // Pino's `silent` method is a no-op log sink
        },
        isLevelEnabled: (level: LogLevel) => target.isLevelEnabled(level),
        child: (bindings: LogMeta) => asPinoLogger(target.child(bindings)),
        flush: (cb?: (err?: Error) => void) => {
            void target.flush().then(
                () => cb?.(),
                (err: unknown) => cb?.(err instanceof Error ? err : new Error(String(err))),
            );
        },
    };
}

export const createPinoBridge = asPinoLogger;
