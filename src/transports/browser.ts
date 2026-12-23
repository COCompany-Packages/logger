import type {
    LogFormatter,
    LogLevelWithSilent,
    LogOutputFormat,
    LogRecord,
    LogTransport,
} from "../types.js";

export interface BrowserConsoleSink {
    debug?(...args: unknown[]): void;
    info?(...args: unknown[]): void;
    warn?(...args: unknown[]): void;
    error?(...args: unknown[]): void;
    log?(...args: unknown[]): void;
}

export interface BrowserConsoleTransportOptions {
    readonly name?: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    /** When `true`, passes structured `context`/`error` objects as secondary DevTools arguments. */
    readonly passStructuredMeta?: boolean;
    /** Custom sink override (defaults to `globalThis.console`). */
    readonly sink?: BrowserConsoleSink;
}

/**
 * Browser-compatible DevTools console transport (zero `node:*` dependencies).
 * Intended to be the sole controlled sink when logging to browser consoles.
 */
export class BrowserConsoleTransport implements LogTransport {
    readonly name: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    private readonly passStructuredMeta: boolean;
    private readonly sink: BrowserConsoleSink;

    constructor(options: BrowserConsoleTransportOptions = {}) {
        this.name = options.name ?? "browser-console";
        if (options.minLevel !== undefined) this.minLevel = options.minLevel;
        if (options.format !== undefined) this.format = options.format;
        this.passStructuredMeta = options.passStructuredMeta ?? false;
        this.sink = options.sink ?? globalThis.console;
    }

    write(record: LogRecord, formatted: string): void {
        const extra: unknown[] = [];
        if (this.passStructuredMeta) {
            if (record.context !== undefined) extra.push(record.context);
            if (record.error !== undefined) extra.push(record.error);
        }

        switch (record.level) {
            case "trace":
            case "debug": {
                const fn = this.sink.debug ?? this.sink.log;
                fn?.call(this.sink, formatted, ...extra);
                break;
            }
            case "info": {
                const fn = this.sink.info ?? this.sink.log;
                fn?.call(this.sink, formatted, ...extra);
                break;
            }
            case "warn": {
                const fn = this.sink.warn ?? this.sink.log;
                fn?.call(this.sink, formatted, ...extra);
                break;
            }
            case "error":
            case "fatal": {
                const fn = this.sink.error ?? this.sink.log;
                fn?.call(this.sink, formatted, ...extra);
                break;
            }
        }
    }
}
