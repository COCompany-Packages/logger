import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "vitest";
import {
    CallbackTransport,
    ConsoleTransport,
    createJsonFormatter,
    createLogger,
    createPrettyFormatter,
    MemoryTransport,
    resolveColorsEnabled,
    RotatingFileTransport,
    StreamTransport,
} from "../dist/esm/index.js";

describe("Formatters & Transports", () => {
    it("renders rich pretty console output with ANSI colors, badges, status colors, nested objects, and stack traces", () => {
        const memory = new MemoryTransport();
        const logger = createLogger({
            level: "debug",
            service: "api",
            module: "http",
            format: "pretty",
            colors: true,
            clock: () => Temporal.Instant.from("2026-12-18T12:00:00.000Z"),
            transports: [memory],
        });

        logger.info("GET /api/v1/streams", {
            correlationId: "11111111-2222-3333-4444-555555555555",
            tenantId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
            userId: "99999999-8888-7777-6666-555555555555",
            statusCode: 200,
            durationMs: 14,
            details: { region: "us-east" },
        });

        const line = memory.lines[0] ?? "";
        const plain = line.replace(/\x1b\[[0-9;]*m/g, "");
        assert.ok(line.includes("\x1b[32m")); // green INFO & 200
        assert.ok(plain.includes("INFO "));
        assert.ok(plain.includes("[api:http]"));
        assert.ok(plain.includes("[req:11111111 tenant:aaaaaaaa user:99999999]"));
        assert.ok(plain.includes("statusCode=200"));
        assert.ok(plain.includes("durationMs=14"));
        assert.ok(plain.includes("details:"));
        assert.ok(plain.includes('"region": "us-east"'));

        memory.clear();
        logger.error("Database connection dropped", { err: new Error("ECONNRESET") });
        const errLine = memory.lines[0] ?? "";
        assert.ok(errLine.includes("ERROR"));
        assert.ok(errLine.includes("Error: ECONNRESET"));
    });

    it("supports GCP and OpenTelemetry JSON schema presets", () => {
        const gcpMem = new MemoryTransport();
        const gcpLogger = createLogger({
            level: "info",
            service: "media-server",
            environment: "production",
            format: "json",
            jsonPreset: "gcp",
            transports: [gcpMem],
        });
        gcpLogger.fatal("Out of memory", { traceId: "projects/p/traces/abc", err: new Error("OOM") });

        const gcpJson = JSON.parse(gcpMem.lines[0] ?? "{}") as Record<string, unknown>;
        assert.equal(gcpJson.severity, "CRITICAL");
        assert.equal(gcpJson["logging.googleapis.com/trace"], "projects/p/traces/abc");
        assert.equal(gcpJson.service, "media-server");
        assert.ok(typeof gcpJson.stack_trace === "string");

        const otelMem = new MemoryTransport();
        const otelLogger = createLogger({
            level: "info",
            project: "co-platform",
            service: "api",
            module: "auth",
            environment: "production",
            format: "json",
            jsonPreset: "otel",
            transports: [otelMem],
        });
        otelLogger.warn("Invalid token", { traceId: "trace-1", spanId: "span-1", userId: "u-1" });

        const otelJson = JSON.parse(otelMem.lines[0] ?? "{}") as Record<string, any>;
        assert.equal(otelJson.SeverityText, "WARN");
        assert.equal(otelJson.SeverityNumber, 13);
        assert.equal(otelJson.Body, "Invalid token");
        assert.equal(otelJson.TraceId, "trace-1");
        assert.equal(otelJson.Resource["service.name"], "api");
        assert.equal(otelJson.Attributes["code.module"], "auth");
        assert.equal(otelJson.Attributes["enduser.id"], "u-1");
        // OTel Timestamp must be a lossless decimal nanosecond string
        assert.equal(typeof otelJson.Timestamp, "string");
        assert.match(otelJson.Timestamp, /^\d{19,}$/);

        // GCP preset must include requestId when present
        gcpMem.clear();
        gcpLogger.info("Traced request", { requestId: "req-42" });
        const gcpReq = JSON.parse(gcpMem.lines[0] ?? "{}") as Record<string, unknown>;
        assert.equal(gcpReq.requestId, "req-42");

        // Pretty formatter must honor timestamp: "none"
        const prettyMem = new MemoryTransport();
        const prettyNoTs = createLogger({
            level: "info",
            format: createPrettyFormatter({ colors: false }),
            timestamp: "none",
            transports: [prettyMem],
        });
        prettyNoTs.info("No timestamp line");
        assert.equal(prettyMem.lines[0], "INFO  No timestamp line");

        // JSON formatter with space must still handle BigInt/circular safely via interceptors
        const spacedJson = createJsonFormatter({ space: 2 });
        const spacedMem = new MemoryTransport();
        const spacedLogger = createLogger({
            level: "info",
            format: spacedJson,
            transports: [spacedMem],
            interceptors: [
                {
                    onLog: (rec) => {
                        const loop: Record<string, unknown> = { big: 123n };
                        loop.self = loop;
                        return { ...rec, context: { ...(rec.context ?? {}), loop } };
                    },
                },
            ],
        });
        spacedLogger.info("Spaced safe JSON");
        assert.ok(spacedMem.lines[0]?.includes('"123n"'));
        assert.ok(spacedMem.lines[0]?.includes('"[Circular]"'));

        // resolveColorsEnabled follows no-color.org for NO_COLOR=""
        assert.equal(resolveColorsEnabled("auto", { NO_COLOR: "", FORCE_COLOR: "1" }), true);
        assert.equal(resolveColorsEnabled("auto", { NO_COLOR: "1", FORCE_COLOR: "1" }), false);
    });

    it("routes ConsoleTransport errors to stderr and info to stdout, and isolates failing transports", () => {
        const outChunks: string[] = [];
        const errChunks: string[] = [];
        const reportedErrors: string[] = [];

        const consoleTransport = new ConsoleTransport({
            stdout: { write: (s) => outChunks.push(s) },
            stderr: { write: (s) => errChunks.push(s) },
        });
        const failingTransport = new CallbackTransport({
            name: "broken-sink",
            onLog: () => {
                throw new Error("sink down");
            },
        });
        const errorOnlyMemory = new MemoryTransport({ minLevel: "error", format: "json" });

        const logger = createLogger({
            level: "info",
            format: "pretty",
            colors: false,
            transports: [failingTransport, consoleTransport, errorOnlyMemory],
            onTransportError: (_err, name) => reportedErrors.push(name),
        });

        logger.info("Healthy");
        logger.error("Broken");

        assert.equal(outChunks.length, 1);
        assert.equal(errChunks.length, 1);
        assert.equal(errorOnlyMemory.records.length, 1);
        assert.equal(errorOnlyMemory.records[0]?.level, "error");
        assert.deepEqual(reportedErrors, ["broken-sink", "broken-sink"]);
    });

    it("supports StreamTransport and RotatingFileTransport with archive retention", async () => {
        const dir = mkdtempSync(join(tmpdir(), "co-logger-test-"));
        try {
            const logFile = join(dir, "app.log");
            const rotating = new RotatingFileTransport({
                filePath: logFile,
                maxSizeBytes: 220,
                maxFiles: 2,
            });

            const streamLines: string[] = [];
            const streamTransport = new StreamTransport({
                stream: { write: (chunk: string) => (streamLines.push(chunk), true) },
                format: "json",
            });

            const logger = createLogger({
                level: "info",
                format: "json",
                transports: [rotating, streamTransport],
            });

            for (let i = 0; i < 6; i += 1) {
                logger.info(`Rotation event #${i}`, { index: i, padding: "x".repeat(40) });
            }

            await logger.close();

            assert.equal(streamLines.length, 6);
            assert.equal(existsSync(logFile), true);
            assert.equal(existsSync(`${logFile}.1`), true);
            assert.equal(existsSync(`${logFile}.3`), false); // maxFiles = 2

            const activeContent = readFileSync(logFile, "utf8").trim();
            assert.ok(activeContent.length > 0);
            const parsed = JSON.parse(activeContent.split("\n")[0] ?? "{}") as { message?: string };
            assert.ok(parsed.message?.startsWith("Rotation event #"));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("handles MemoryTransport maxEntries=0, defensive copy, flush/close errors, and StreamTransport close edge cases", async () => {
        const zeroMem = new MemoryTransport({ maxEntries: 0 });
        zeroMem.write(
            {
                timestamp: Temporal.Now.instant(),
                formattedTimestamp: "now",
                level: "info",
                levelValue: 30,
                severity: "INFO",
                message: "dropped",
                environment: "test",
            },
            "dropped",
        );
        assert.equal(zeroMem.entries.length, 0);

        const copyMem = new MemoryTransport({ maxEntries: 2 });
        const baseRec = {
            timestamp: Temporal.Now.instant(),
            formattedTimestamp: "now",
            level: "info" as const,
            levelValue: 30,
            severity: "INFO",
            message: "kept",
            environment: "test" as const,
        };
        copyMem.write(baseRec, "kept");
        const snapshot = copyMem.entries as unknown as unknown[];
        snapshot.pop();
        assert.equal(copyMem.entries.length, 1);

        const reportedErrors: string[] = [];
        const badFlush = new CallbackTransport({
            name: "bad-flush",
            onLog: () => undefined,
            onFlush: () => {
                throw new Error("flush boom");
            },
            onClose: () => {
                throw new Error("close boom");
            },
        });
        const l = createLogger({
            level: "info",
            transports: [badFlush],
            onTransportError: (_err, name) => reportedErrors.push(name),
        });
        await l.close();
        assert.deepEqual(reportedErrors, ["bad-flush", "bad-flush"]);

        // Already-destroyed stream must resolve close() immediately without hanging
        const destroyedStream = new StreamTransport({
            stream: {
                destroyed: true,
                write: () => true,
                end: () => {
                    throw new Error("should not call end");
                },
            },
            closeStreamOnClose: true,
        });
        await destroyedStream.close();
    });
});
