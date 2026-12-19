import type { Writable } from "node:stream";
import type { LogFormatter, LogLevelWithSilent, LogOutputFormat, LogRecord, LogTransport } from "../types.js";

export interface StreamTransportOptions {
    readonly name?: string;
    readonly stream: Pick<Writable, "write"> & Partial<Pick<Writable, "end">>;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    readonly closeStreamOnClose?: boolean;
}

export class StreamTransport implements LogTransport {
    readonly name: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    private readonly stream: Pick<Writable, "write"> & Partial<Pick<Writable, "end">>;
    private readonly closeStreamOnClose: boolean;

    constructor(options: StreamTransportOptions) {
        this.name = options.name ?? "stream";
        this.stream = options.stream;
        if (options.minLevel !== undefined) this.minLevel = options.minLevel;
        if (options.format !== undefined) this.format = options.format;
        this.closeStreamOnClose = options.closeStreamOnClose ?? false;
    }

    write(_record: LogRecord, formatted: string): void {
        const line = formatted.endsWith("\n") ? formatted : `${formatted}\n`;
        this.stream.write(line);
    }

    async close(): Promise<void> {
        if (this.closeStreamOnClose && typeof this.stream.end === "function") {
            await new Promise<void>((resolve) => {
                this.stream.end?.(() => resolve());
            });
        }
    }
}
