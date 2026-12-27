import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
    BrowserConsoleTransport,
    configureDefaultBrowserLogger,
    createBrowserLogger,
    getDefaultBrowserLogger,
    MemoryTransport,
    silenceDefaultBrowserLogger,
} from "../dist/esm/browser/index.js";
import {
    CO_LOGGER_TOKEN,
    createAngularLogger,
    provideCoLogger,
} from "../dist/esm/adapters/angular.js";

describe("@co-company/logger/browser & @co-company/logger/angular", () => {
    it("logs via BrowserConsoleTransport with redaction, external level/transport control, and silencing", () => {
        const calls: Array<{ method: string; args: unknown[] }> = [];
        const sink = {
            debug: (...args: unknown[]) => calls.push({ method: "debug", args }),
            info: (...args: unknown[]) => calls.push({ method: "info", args }),
            warn: (...args: unknown[]) => calls.push({ method: "warn", args }),
            error: (...args: unknown[]) => calls.push({ method: "error", args }),
        };

        const logger = createBrowserLogger({
            service: "web-portal",
            level: "debug",
            sink,
        });

        logger.debug("Booting UI");
        logger.info("Signed in", { token: "super-secret-jwt", user: "ada" });
        logger.warn("Slow network");
        logger.error(new Error("Render failure"));

        assert.deepEqual(
            calls.map((c) => c.method),
            ["debug", "info", "warn", "error"],
        );
        const infoLine = String(calls[1]?.args[0] ?? "");
        assert.ok(!infoLine.includes("super-secret-jwt"));
        assert.ok(infoLine.includes("[REDACTED]"));

        // Redirect destination dynamically from outside
        const memory = new MemoryTransport();
        logger.setTransports([memory]);
        logger.info("Redirected entry");
        assert.equal(memory.records.length, 1);
        assert.equal(calls.length, 4);

        // Silence from outside
        logger.silence();
        logger.error("Should be suppressed");
        assert.equal(memory.records.length, 1);
    });

    it("supports default browser logger configuration and Angular provider", () => {
        const memory = new MemoryTransport();
        configureDefaultBrowserLogger({
            level: "info",
            transports: [memory],
            service: "shared-ui",
        });

        getDefaultBrowserLogger().info("Global browser event");
        assert.equal(memory.records.length, 1);

        silenceDefaultBrowserLogger();
        getDefaultBrowserLogger().error("Muted event");
        assert.equal(memory.records.length, 1);

        const [provider] = provideCoLogger({
            service: "angular-portal",
            level: "info",
            transports: [memory],
        });
        assert.equal(provider.provide, CO_LOGGER_TOKEN);
        provider.useValue.info("Angular DI log");
        assert.equal(memory.records.length, 2);

        const direct = createAngularLogger({
            transports: [new BrowserConsoleTransport({ sink: { info: () => undefined } })],
        });
        assert.equal(direct.service, "angular-app");
    });

    it("serializes structured metadata safely in browsers without global Buffer", () => {
        const memory = new MemoryTransport();
        const logger = createBrowserLogger({
            service: "browser-only",
            level: "debug",
            transports: [memory],
        });

        const originalBuffer = globalThis.Buffer;
        Object.defineProperty(globalThis, "Buffer", {
            configurable: true,
            writable: true,
            value: undefined,
        });

        try {
            logger.debug("Background task enqueued", {
                taskId: "co-task-1",
                name: "Generar reporte mensual PDF",
                priority: "normal",
                nested: { ok: true, items: [1, 2] },
            });
            assert.equal(memory.records.length, 1);
            assert.equal(memory.records[0]?.context?.taskId, "co-task-1");
        } finally {
            Object.defineProperty(globalThis, "Buffer", {
                configurable: true,
                writable: true,
                value: originalBuffer,
            });
        }
    });
});
