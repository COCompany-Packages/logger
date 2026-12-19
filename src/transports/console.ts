import type { LogFormatter, LogLevelWithSilent, LogOutputFormat, LogRecord, LogTransport } from "../types.js";

export interface ConsoleTransportOptions {
    readonly name?: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    /**
     * When true (default), `error` and `fatal` write to stderr while lower levels write to stdout.
     * When false, all levels write to stdout.
     */
    readonly stderrForErrors?: boolean;
    readonly stdout?: { write(chunk: string): unknown };
    readonly stderr?: { write(chunk: string): unknown };
}

export class ConsoleTransport implements LogTransport {
    readonly name: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    private readonly stderrForErrors: boolean;
    private readonly stdout: { write(chunk: string): unknown };
    private readonly stderr: { write(chunk: string): unknown };

    constructor(options: ConsoleTransportOptions = {}) {
        this.name = options.name ?? "console";
        if (options.minLevel !== undefined) this.minLevel = options.minLevel;
        if (options.format !== undefined) this.format = options.format;
        this.stderrForErrors = options.stderrForErrors ?? true;
        this.stdout = options.stdout ?? process.stdout;
        this.stderr = options.stderr ?? process.stderr;
    }

    write(record: LogRecord, formatted: string): void {
        const line = formatted.endsWith("\n") ? formatted : `${formatted}\n`;
        const isErr = record.level === "error" || record.level === "fatal";
        if (this.stderrForErrors && isErr) {
            this.stderr.write(line);
        } else {
            this.stdout.write(line);
        }
    }
}
