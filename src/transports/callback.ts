import type { LogFormatter, LogLevelWithSilent, LogOutputFormat, LogRecord, LogTransport } from "../types.js";

export interface CallbackTransportOptions {
    readonly name?: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    readonly onLog: (record: LogRecord, formatted: string) => void;
    readonly onFlush?: () => Promise<void> | void;
    readonly onClose?: () => Promise<void> | void;
}

/**
 * Flexible transport adapter for plugging external observability sinks
 * (Datadog, Grafana Loki, Sentry, OpenTelemetry, HTTP collectors, queues).
 */
export class CallbackTransport implements LogTransport {
    readonly name: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    private readonly onLog: (record: LogRecord, formatted: string) => void;
    private readonly onFlush?: () => Promise<void> | void;
    private readonly onClose?: () => Promise<void> | void;

    constructor(options: CallbackTransportOptions) {
        this.name = options.name ?? "callback";
        if (options.minLevel !== undefined) this.minLevel = options.minLevel;
        if (options.format !== undefined) this.format = options.format;
        this.onLog = options.onLog;
        if (options.onFlush) this.onFlush = options.onFlush;
        if (options.onClose) this.onClose = options.onClose;
    }

    write(record: LogRecord, formatted: string): void {
        this.onLog(record, formatted);
    }

    async flush(): Promise<void> {
        await this.onFlush?.();
    }

    async close(): Promise<void> {
        await this.onClose?.();
    }
}
