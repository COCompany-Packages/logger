import type { LogFormatter, LogLevelWithSilent, LogOutputFormat, LogRecord, LogTransport } from "../types.js";

export interface MemoryLogEntry {
    readonly record: LogRecord;
    readonly formatted: string;
}

export interface MemoryTransportOptions {
    readonly name?: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    readonly maxEntries?: number;
}

/**
 * In-memory ring-buffer transport ideal for unit tests, diagnostics, and assertions.
 */
export class MemoryTransport implements LogTransport {
    readonly name: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    private readonly maxEntries: number;
    private readonly buffer: MemoryLogEntry[] = [];

    constructor(options: MemoryTransportOptions = {}) {
        this.name = options.name ?? "memory";
        if (options.minLevel !== undefined) this.minLevel = options.minLevel;
        if (options.format !== undefined) this.format = options.format;
        this.maxEntries =
            options.maxEntries !== undefined && Number.isFinite(options.maxEntries)
                ? Math.max(0, Math.floor(options.maxEntries))
                : 1000;
    }

    write(record: LogRecord, formatted: string): void {
        if (this.maxEntries === 0) {
            return;
        }
        while (this.buffer.length >= this.maxEntries) {
            this.buffer.shift();
        }
        this.buffer.push({ record, formatted });
    }

    get entries(): readonly MemoryLogEntry[] {
        return [...this.buffer];
    }

    get records(): readonly LogRecord[] {
        return this.buffer.map((entry) => entry.record);
    }

    get lines(): readonly string[] {
        return this.buffer.map((entry) => entry.formatted);
    }

    clear(): void {
        this.buffer.length = 0;
    }
}
