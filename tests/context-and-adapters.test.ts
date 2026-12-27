import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
    createLogger,
    LogContextStore,
    MemoryTransport,
    runWithLogContext,
    updateLogContext,
} from "../dist/esm/index.js";
import {
    createExpressContextMiddleware,
    createExpressErrorLoggerMiddleware,
    createExpressHttpLoggerMiddleware,
    createLegacyMediaLogger,
    createPinoCompatLogger,
    NestLoggerAdapter,
} from "../dist/esm/adapters/index.js";

describe("AsyncLocalStorage Context & Framework Adapters", () => {
    it("propagates AsyncLocalStorage context across async boundaries and child loggers", async () => {
        const memory = new MemoryTransport();
        const logger = createLogger({
            level: "info",
            service: "api",
            format: "json",
            transports: [memory],
        });
        const child = logger.child({ module: "streams" });

        await Promise.all([
            runWithLogContext({ correlationId: "11111111-1111-1111-1111-111111111111" }, async () => {
                await new Promise((r) => setTimeout(r, 15));
                updateLogContext({ tenantId: "tenant-A", userId: "user-A" });
                child.info("Task A");
            }),
            runWithLogContext({ correlationId: "22222222-2222-2222-2222-222222222222" }, async () => {
                await new Promise((r) => setTimeout(r, 5));
                updateLogContext({ tenantId: "tenant-B", userId: "user-B" });
                child.info("Task B");
            }),
        ]);

        const recA = memory.records.find((r) => r.message === "Task A");
        const recB = memory.records.find((r) => r.message === "Task B");
        assert.ok(recA && recB);

        assert.equal(recA.module, "streams");
        assert.equal(recA.correlationId, "11111111-1111-1111-1111-111111111111");
        assert.equal(recA.tenantId, "tenant-A");
        assert.equal(recA.userId, "user-A");

        assert.equal(recB.module, "streams");
        assert.equal(recB.correlationId, "22222222-2222-2222-2222-222222222222");
        assert.equal(recB.tenantId, "tenant-B");
        assert.equal(recB.userId, "user-B");
    });

    it("integrates with Express via context, HTTP logger (with URL sanitization), and error middlewares", () => {
        const store = new LogContextStore();
        const memory = new MemoryTransport();
        const logger = createLogger({
            level: "debug",
            service: "api",
            format: "json",
            contextStore: store,
            transports: [memory],
        });

        const ctxMw = createExpressContextMiddleware({ contextStore: store });
        const httpMw = createExpressHttpLoggerMiddleware({
            logger,
            skip: (req) => req.path === "/health",
        });
        const errMw = createExpressErrorLoggerMiddleware({ logger });

        const headersOut: Record<string, string> = {};
        let finishListener: (() => void) | undefined;

        const req = {
            method: "GET",
            path: "/live/ch1",
            originalUrl: "/live/ch1?access_token=secret_playback_token&quality=1080p",
            headers: {
                "x-correlation-id": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
            },
        };
        const res = {
            statusCode: 200,
            setHeader(name: string, value: string) {
                headersOut[name.toLowerCase()] = value;
            },
            on(event: "finish" | "close", cb: () => void) {
                if (event === "finish") finishListener = cb;
            },
        };

        ctxMw(req, res, () => {
            httpMw(req, res, () => {
                // Simulate request finishing inside the bound context
                finishListener?.();

                // Simulate an unhandled error hitting the error middleware
                let forwardedErr: unknown;
                errMw(new Error("Unexpected crash"), req, res, (e) => {
                    forwardedErr = e;
                });
                assert.ok(forwardedErr instanceof Error);
            });
        });

        assert.equal(headersOut["x-correlation-id"], "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");
        assert.equal(memory.records.length, 2);

        const httpRec = memory.records[0];
        assert.equal(httpRec?.level, "info");
        assert.equal(httpRec?.correlationId, "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");
        assert.ok(httpRec?.message.includes("access_token=[REDACTED]"));
        assert.ok(!httpRec?.message.includes("secret_playback_token"));
        assert.equal(httpRec?.context?.statusCode, 200);

        const errRec = memory.records[1];
        assert.equal(errRec?.level, "error");
        assert.equal(errRec?.error?.message, "Unexpected crash");
        assert.equal(errRec?.correlationId, "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");

        // Aborted request emitting "close" without writableEnded=true should still log once
        memory.clear();
        let closeListener: (() => void) | undefined;
        const abortedRes = {
            statusCode: 499,
            writableEnded: false,
            on(event: "finish" | "close", cb: () => void) {
                if (event === "close") closeListener = cb;
            },
        };
        httpMw(req, abortedRes, () => {
            closeListener?.();
            closeListener?.();
        });
        assert.equal(memory.records.length, 1);
        assert.equal(memory.records[0]?.context?.statusCode, 499);
    });

    it("integrates with NestJS via NestLoggerAdapter without requiring @nestjs/common", () => {
        const memory = new MemoryTransport();
        const coreLogger = createLogger({
            level: "trace",
            service: "billing-service",
            format: "json",
            transports: [memory],
        });

        const nestLogger = new NestLoggerAdapter(coreLogger);
        nestLogger.verbose("Bootstrapping providers", "InstanceLoader");
        nestLogger.debug("Loaded config", { env: "dev" }, "ConfigModule");
        nestLogger.log("Nest application successfully started", "NestApplication");
        nestLogger.warn("Deprecated endpoint used", "UsersController");
        nestLogger.error("Payment gateway timeout", "Error: Timeout\n    at pay (billing.ts:10:5)", "BillingService");
        nestLogger.fatal(new Error("Unrecoverable panic"), "Bootstrap");

        assert.deepEqual(
            memory.records.map((r) => ({ level: r.level, module: r.module })),
            [
                { level: "trace", module: "InstanceLoader" },
                { level: "debug", module: "ConfigModule" },
                { level: "info", module: "NestApplication" },
                { level: "warn", module: "UsersController" },
                { level: "error", module: "BillingService" },
                { level: "fatal", module: "Bootstrap" },
            ],
        );
        assert.ok(memory.records[4]?.error?.stack?.includes("billing.ts:10:5"));
        assert.equal(memory.records[5]?.error?.message, "Unrecoverable panic");

        nestLogger.setLogLevels(["warn", "error"]);
        assert.equal(coreLogger.level, "warn");
    });

    it("provides drop-in Pino and Legacy Media Server compatibility wrappers", () => {
        const memory = new MemoryTransport();
        const coreLogger = createLogger({
            level: "debug",
            service: "media-api",
            format: "json",
            transports: [memory],
        });

        const pinoCompat = createPinoCompatLogger(coreLogger);
        runWithLogContext({ correlationId: "33333333-3333-3333-3333-333333333333" }, () => {
            const childCompat = pinoCompat.child({ module: "worker" });
            childCompat.info({ jobId: "j-1" }, "Processed job");
        });

        const mediaCompat = createLegacyMediaLogger(coreLogger);
        mediaCompat.warn("Audio stream_auth rejected", { mount: "/live/ch1", pass: "secret" });

        assert.equal(memory.records.length, 2);
        assert.equal(memory.records[0]?.module, "worker");
        assert.equal(memory.records[0]?.correlationId, "33333333-3333-3333-3333-333333333333");
        assert.equal(memory.records[0]?.context?.jobId, "j-1");

        assert.equal(memory.records[1]?.level, "warn");
        assert.equal(memory.records[1]?.context?.pass, "[REDACTED]");
    });
});
