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
 * Structural Consola logger contract requiring zero runtime `consola` dependency.
 */
export interface ConsolaLike {
    trace?(message: unknown, ...args: unknown[]): void;
    debug?(message: unknown, ...args: unknown[]): void;
    info?(message: unknown, ...args: unknown[]): void;
    log?(message: unknown, ...args: unknown[]): void;
    success?(message: unknown, ...args: unknown[]): void;
    ready?(message: unknown, ...args: unknown[]): void;
    start?(message: unknown, ...args: unknown[]): void;
    warn?(message: unknown, ...args: unknown[]): void;
    error?(message: unknown, ...args: unknown[]): void;
    fatal?(message: unknown, ...args: unknown[]): void;
    withTag?(tag: string): ConsolaLike;
}

export interface ConsolaTransportOptions extends ExternalTransportMetadataOptions {
    readonly consola: ConsolaLike;
    readonly name?: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
}

/**
 * `LogTransport` that forwards sanitized `@co-company/logger` records to a Consola instance.
 */
export class ConsolaTransport implements LogTransport {
    readonly name: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    private readonly consola: ConsolaLike;
    private readonly metaOptions: ExternalTransportMetadataOptions;

    constructor(options: ConsolaTransportOptions) {
        this.name = options.name ?? "consola";
        this.consola = options.consola;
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
        const target =
            record.module && typeof this.consola.withTag === "function"
                ? this.consola.withTag(record.module)
                : this.consola;
        const payload = buildExternalPayload(record, this.metaOptions);
        const hasPayload = Object.keys(payload).length > 0;
        const fn = target[record.level] ?? target.log ?? target.info;
        if (typeof fn !== "function") return;
        if (hasPayload) {
            fn.call(target, record.message, payload);
        } else {
            fn.call(target, record.message);
        }
    }
}

export function createConsolaTransport(options: ConsolaTransportOptions): ConsolaTransport {
    return new ConsolaTransport(options);
}

export interface ConsolaBridgeLogger extends ConsolaLike {
    trace(message: unknown, ...args: unknown[]): void;
    debug(message: unknown, ...args: unknown[]): void;
    info(message: unknown, ...args: unknown[]): void;
    log(message: unknown, ...args: unknown[]): void;
    success(message: unknown, ...args: unknown[]): void;
    ready(message: unknown, ...args: unknown[]): void;
    start(message: unknown, ...args: unknown[]): void;
    warn(message: unknown, ...args: unknown[]): void;
    error(message: unknown, ...args: unknown[]): void;
    fatal(message: unknown, ...args: unknown[]): void;
    withTag(tag: string): ConsolaBridgeLogger;
}

/**
 * Wraps a `@co-company/logger` instance in a Consola-compatible interface.
 */
export function asConsolaLogger(target: Logger): ConsolaBridgeLogger {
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
        trace: dispatch("trace"),
        debug: dispatch("debug"),
        info: dispatch("info"),
        log: dispatch("info"),
        success: dispatch("info"),
        ready: dispatch("info"),
        start: dispatch("info"),
        warn: dispatch("warn"),
        error: dispatch("error"),
        fatal: dispatch("fatal"),
        withTag: (tag: string) => asConsolaLogger(target.child({ module: tag })),
    };
}

export const createConsolaBridge = asConsolaLogger;
