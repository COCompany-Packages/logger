import type { Writable } from "node:stream";
import type { LogFormatter, LogLevelWithSilent, LogOutputFormat, LogRecord, LogTransport } from "../types.js";

export interface StreamTransportOptions {
    readonly name?: string;
    readonly stream: Pick<Writable, "write"> &
        Partial<Pick<Writable, "end" | "once" | "off" | "destroyed" | "writableEnded">>;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    readonly closeStreamOnClose?: boolean;
}

export class StreamTransport implements LogTransport {
    readonly name: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    private readonly stream: StreamTransportOptions["stream"];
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
        if (!this.closeStreamOnClose || typeof this.stream.end !== "function") {
            return;
        }
        if (this.stream.destroyed || this.stream.writableEnded) {
            return;
        }
        await new Promise<void>((resolve, reject) => {
            let settled = false;
            const cleanup = (): void => {
                this.stream.off?.("error", onError);
                this.stream.off?.("close", onClose);
            };
            const finish = (err?: unknown): void => {
                if (settled) {
                    return;
                }
                settled = true;
                cleanup();
                if (err !== undefined) {
                    reject(err);
                } else {
                    resolve();
                }
            };
            const onError = (err: unknown): void => finish(err);
            const onClose = (): void => finish();

            this.stream.once?.("error", onError);
            this.stream.once?.("close", onClose);

            try {
                this.stream.end?.(() => finish());
            } catch (err) {
                finish(err);
            }
        });
    }
}
