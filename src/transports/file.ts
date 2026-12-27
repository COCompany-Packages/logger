import { appendFileSync, existsSync, mkdirSync, renameSync, statSync, unlinkSync } from "node:fs";
import { dirname } from "node:path";
import type { LogFormatter, LogLevelWithSilent, LogOutputFormat, LogRecord, LogTransport } from "../types.js";

export interface FileTransportOptions {
    readonly name?: string;
    readonly filePath: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    readonly ensureDirectory?: boolean;
}

export class FileTransport implements LogTransport {
    readonly name: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    protected readonly filePath: string;
    private readonly ensureDirectory: boolean;

    constructor(options: FileTransportOptions) {
        this.name = options.name ?? "file";
        this.filePath = options.filePath;
        if (options.minLevel !== undefined) this.minLevel = options.minLevel;
        this.format = options.format ?? "json";
        this.ensureDirectory = options.ensureDirectory ?? true;
    }

    protected prepareDirectory(): void {
        if (!this.ensureDirectory) {
            return;
        }
        const dir = dirname(this.filePath);
        if (!existsSync(dir)) {
            mkdirSync(dir, { recursive: true });
        }
    }

    write(_record: LogRecord, formatted: string): void {
        this.prepareDirectory();
        const line = formatted.endsWith("\n") ? formatted : `${formatted}\n`;
        appendFileSync(this.filePath, line, "utf8");
    }
}

export interface RotatingFileTransportOptions extends FileTransportOptions {
    /** Maximum file size in bytes before rotation (default: 10 MiB). */
    readonly maxSizeBytes?: number;
    /** Number of rotated archive files to retain (default: 5). */
    readonly maxFiles?: number;
}

/**
 * Size-based rotating file transport (`app.log` -> `app.log.1` -> `app.log.2` ...).
 */
export class RotatingFileTransport extends FileTransport {
    private readonly maxSizeBytes: number;
    private readonly maxFiles: number;

    constructor(options: RotatingFileTransportOptions) {
        super({ ...options, name: options.name ?? "rotating-file" });
        this.maxSizeBytes =
            options.maxSizeBytes !== undefined &&
            Number.isFinite(options.maxSizeBytes) &&
            options.maxSizeBytes > 0
                ? Math.floor(options.maxSizeBytes)
                : 10 * 1024 * 1024;
        this.maxFiles =
            options.maxFiles !== undefined && Number.isFinite(options.maxFiles)
                ? Math.max(1, Math.floor(options.maxFiles))
                : 5;
    }

    private rotateIfNeeded(incomingBytes: number): void {
        if (!existsSync(this.filePath)) {
            return;
        }
        const currentSize = statSync(this.filePath).size;
        if (currentSize + incomingBytes <= this.maxSizeBytes) {
            return;
        }

        // Remove oldest archive if it exists
        const oldestPath = `${this.filePath}.${this.maxFiles}`;
        if (existsSync(oldestPath)) {
            unlinkSync(oldestPath);
        }

        // Shift archives upward: .(n-1) -> .n
        for (let i = this.maxFiles - 1; i >= 1; i -= 1) {
            const from = `${this.filePath}.${i}`;
            const to = `${this.filePath}.${i + 1}`;
            if (existsSync(from)) {
                renameSync(from, to);
            }
        }

        // Move active file to .1
        renameSync(this.filePath, `${this.filePath}.1`);
    }

    override write(_record: LogRecord, formatted: string): void {
        this.prepareDirectory();
        const line = formatted.endsWith("\n") ? formatted : `${formatted}\n`;
        this.rotateIfNeeded(Buffer.byteLength(line, "utf8"));
        appendFileSync(this.filePath, line, "utf8");
    }
}
