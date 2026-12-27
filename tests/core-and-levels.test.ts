import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
    createLogger,
    isValidLogLevel,
    MemoryTransport,
    parseLogLevel,
    resolveConfigFromEnv,
    resolveEnvironment,
} from "../dist/esm/index.js";

describe("Core Logger & Levels", () => {
    it("supports all 6 levels (trace, debug, info, warn, error, fatal) and filters by minLevel", () => {
        const memory = new MemoryTransport();
        const logger = createLogger({
            level: "trace",
            environment: "development",
            format: "json",
            transports: [memory],
        });

        logger.trace("t-msg");
        logger.debug("d-msg");
        logger.info("i-msg");
        logger.warn("w-msg");
        logger.error("e-msg");
        logger.fatal("f-msg");

        assert.deepEqual(
            memory.records.map((r) => r.level),
            ["trace", "debug", "info", "warn", "error", "fatal"],
        );
        assert.deepEqual(
            memory.records.map((r) => r.levelValue),
            [10, 20, 30, 40, 50, 60],
        );

        memory.clear();
        logger.setLevel("warn");
        assert.equal(logger.isLevelEnabled("info"), false);
        assert.equal(logger.isLevelEnabled("warn"), true);
        assert.equal(logger.isLevelEnabled("fatal"), true);

        logger.trace("ignored");
        logger.debug("ignored");
        logger.info("ignored");
        logger.warn("kept-warn");
        logger.error("kept-error");
        logger.fatal("kept-fatal");

        assert.deepEqual(
            memory.records.map((r) => r.message),
            ["kept-warn", "kept-error", "kept-fatal"],
        );

        memory.clear();
        logger.setLevel("silent");
        logger.fatal("suppressed");
        assert.equal(memory.records.length, 0);
    });

    it("supports canonical (msg, meta), Pino-style (meta, msg), and (Error, msg) signatures", () => {
        const memory = new MemoryTransport();
        const logger = createLogger({
            level: "debug",
            format: "json",
            transports: [memory],
        });

        logger.info("Canonical call", { port: 3000 });
        logger.info({ port: 3001 }, "Pino-style call");
        logger.error(new Error("Boom"), "Failure happened");

        assert.equal(memory.records.length, 3);
        assert.equal(memory.records[0]?.message, "Canonical call");
        assert.equal(memory.records[0]?.context?.port, 3000);

        assert.equal(memory.records[1]?.message, "Pino-style call");
        assert.equal(memory.records[1]?.context?.port, 3001);

        assert.equal(memory.records[2]?.message, "Failure happened");
        assert.equal(memory.records[2]?.error?.message, "Boom");
    });

    it("attaches project, service, module, version, defaultContext, and child bindings", () => {
        const memory = new MemoryTransport();
        const root = createLogger({
            level: "info",
            project: "co-platform",
            service: "api",
            version: "1.2.3",
            environment: "production",
            format: "json",
            defaultContext: { region: "us-central1" },
            transports: [memory],
        });

        const child = root.child({ module: "job-queue", workerId: "w-42" });
        child.info("Job started", { jobId: "j-99" });

        const rec = memory.records[0];
        assert.ok(rec);
        assert.equal(rec.project, "co-platform");
        assert.equal(rec.service, "api");
        assert.equal(rec.module, "job-queue");
        assert.equal(rec.version, "1.2.3");
        assert.equal(rec.environment, "production");
        assert.equal(typeof rec.pid, "number");
        assert.equal(typeof rec.hostname, "string");
        assert.equal(rec.context?.region, "us-central1");
        assert.equal(rec.context?.workerId, "w-42");
        assert.equal(rec.context?.jobId, "j-99");
    });

    it("supports configurable timestamp formats (iso, local, time, epoch, none, custom)", () => {
        const fixedInstant = Temporal.Instant.from("2026-12-18T15:30:45.123Z");

        const runWithTimestamp = (timestamp: Parameters<typeof createLogger>[0]["timestamp"]) => {
            const memory = new MemoryTransport();
            const logger = createLogger({
                level: "info",
                format: "json",
                timestamp,
                clock: () => fixedInstant,
                transports: [memory],
            });
            logger.info("tick");
            return memory.records[0]?.formattedTimestamp;
        };

        assert.equal(runWithTimestamp("iso"), "2026-12-18T15:30:45.123Z");
        assert.match(String(runWithTimestamp("local")), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}$/);
        assert.match(String(runWithTimestamp("time")), /^\d{2}:\d{2}:\d{2}\.\d{3}$/);
        assert.equal(runWithTimestamp("epoch"), fixedInstant.epochMilliseconds);
        assert.equal(runWithTimestamp("none"), undefined);
        assert.equal(
            runWithTimestamp((inst) => `custom:${inst.toZonedDateTimeISO("UTC").year}`),
            "custom:2026",
        );
    });

    it("resolves environment-specific defaults for development, test, and production", () => {
        assert.equal(resolveEnvironment({ NODE_ENV: "development" }), "development");
        assert.equal(resolveEnvironment({ NODE_ENV: "test" }), "test");
        assert.equal(resolveEnvironment({ VITEST: "true", NODE_ENV: "development" }), "test");
        assert.equal(resolveEnvironment({ NODE_ENV: "production" }), "production");

        const devCfg = resolveConfigFromEnv({}, { NODE_ENV: "development" });
        assert.equal(devCfg.level, "debug");
        assert.equal(devCfg.format, "pretty");
        assert.equal(devCfg.includeHostMetadata, false);

        const testCfg = resolveConfigFromEnv({}, { NODE_ENV: "test" });
        assert.equal(testCfg.level, "silent");
        assert.equal(testCfg.format, "json");
        assert.equal(testCfg.colors, false);

        const prodCfg = resolveConfigFromEnv({}, { NODE_ENV: "production" });
        assert.equal(prodCfg.level, "info");
        assert.equal(prodCfg.format, "json");
        assert.equal(prodCfg.colors, false);
        assert.equal(prodCfg.includeHostMetadata, true);

        const envOverride = resolveConfigFromEnv(
            {},
            {
                NODE_ENV: "production",
                LOG_LEVEL: "warn",
                LOG_FORMAT: "pretty",
                LOG_SERVICE: "media-server",
                NO_COLOR: "1",
            },
        );
        assert.equal(envOverride.level, "warn");
        assert.equal(envOverride.format, "pretty");
        assert.equal(envOverride.service, "media-server");
        assert.equal(envOverride.colors, false);

        // NO_COLOR="" must not disable color per no-color.org
        const emptyNoColor = resolveConfigFromEnv({}, { NODE_ENV: "production", NO_COLOR: "", LOG_COLORS: "true" });
        assert.equal(emptyNoColor.colors, true);

        // Prototype keys must not match level aliases
        assert.equal(isValidLogLevel("toString"), false);
        assert.equal(isValidLogLevel("constructor"), false);
        assert.equal(parseLogLevel("constructor", "info"), "info");
        assert.equal(parseLogLevel("warning", "info"), "warn");
    });
});
