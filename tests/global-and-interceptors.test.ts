import { afterEach, describe, expect, it, vi } from "vitest";
import {
    configureLogger,
    createLogger,
    createLogInterceptor,
    isLoggerConfigured,
    logger,
    MemoryTransport,
    resetLogger,
} from "../src/index.js";
import {
    browserLogger,
    configureBrowserLogger,
    createBrowserLogger,
    isBrowserLoggerConfigured,
    resetBrowserLogger,
} from "../src/browser/index.js";
import { createAngularLogger } from "../src/adapters/angular.js";
import {
    createExpressErrorLoggerMiddleware,
    createExpressHttpLoggerMiddleware,
} from "../src/adapters/express.js";
import { createHonoLoggerMiddleware } from "../src/adapters/hono.js";
import { createKoaLoggerMiddleware } from "../src/adapters/koa.js";
import { createNestLogger } from "../src/adapters/nestjs.js";

afterEach(() => {
    resetLogger();
    resetBrowserLogger();
});

describe("@co-company/logger — Global Singleton, Interceptors & Adapters", () => {
    it("allows module-level `logger` and `logger.child()` before `configureLogger()` and applies interceptors", () => {
        expect(isLoggerConfigured()).toBe(false);

        // Created at module top-level BEFORE root.ts configures the global logger
        const authLogger = logger.child({ module: "auth", component: "oauth" });

        const memory = new MemoryTransport();
        configureLogger({
            service: "co-api",
            environment: "production",
            level: "info",
            transports: [memory],
            interceptors: [
                createLogInterceptor(
                    (record) => ({
                        ...record,
                        context: { ...(record.context ?? {}), interceptedBy: "global" },
                    }),
                    { name: "enrich-global" },
                ),
                createLogInterceptor(
                    (record) => (record.message.includes("DROP_ME") ? false : record),
                    { name: "drop-noise" },
                ),
            ],
        });

        expect(isLoggerConfigured()).toBe(true);

        authLogger.info("User signed in", { userId: "u-1" });
        authLogger.info("DROP_ME noisy event");

        expect(memory.entries).toHaveLength(1);
        const rec = memory.entries[0]!.record;
        expect(rec.service).toBe("co-api");
        expect(rec.module).toBe("auth");
        expect(rec.userId).toBe("u-1");
        expect(rec.context).toMatchObject({ component: "oauth", interceptedBy: "global" });

        // Dynamic interceptor add/remove on global logger
        const eject = logger.use(
            createLogInterceptor(
                (record) => ({
                    ...record,
                    message: `[ALERT] ${record.message}`,
                }),
                { name: "warn-prefix", match: { levels: ["warn", "error"] } },
            ),
        );
        expect(logger.getInterceptors()).toHaveLength(3);

        logger.warn("High latency");
        logger.info("Normal info");
        expect(memory.entries[1]!.record.message).toBe("[ALERT] High latency");
        expect(memory.entries[2]!.record.message).toBe("Normal info");

        eject();
        expect(logger.getInterceptors()).toHaveLength(2);
    });

    it("keeps `createLogger()` isolated from global logger configuration and interceptors", () => {
        const globalMem = new MemoryTransport();
        const localMem = new MemoryTransport();

        configureLogger({
            service: "global-svc",
            level: "info",
            transports: [globalMem],
            interceptors: [
                createLogInterceptor((rec) => ({ ...rec, message: `GLOBAL:${rec.message}` })),
            ],
        });

        const isolated = createLogger({
            service: "isolated-svc",
            level: "info",
            transports: [localMem],
        });

        isolated.info("hello");
        expect(globalMem.entries).toHaveLength(0);
        expect(localMem.entries).toHaveLength(1);
        expect(localMem.entries[0]!.record.service).toBe("isolated-svc");
        expect(localMem.entries[0]!.record.message).toBe("hello");
    });

    it("supports global browserLogger, interceptors, and Angular adapter reuse", () => {
        const mem = new MemoryTransport();
        expect(isBrowserLoggerConfigured()).toBe(false);

        configureBrowserLogger({
            service: "co-web",
            level: "info",
            transports: [mem],
            interceptors: [
                createLogInterceptor((rec) => ({
                    ...rec,
                    context: { ...(rec.context ?? {}), app: "frontend" },
                })),
            ],
        });

        expect(isBrowserLoggerConfigured()).toBe(true);
        browserLogger.info("Mounted");
        expect(mem.entries).toHaveLength(1);
        expect(mem.entries[0]!.record.service).toBe("co-web");
        expect(mem.entries[0]!.record.context).toMatchObject({ app: "frontend" });

        // Angular adapter automatically reuses global configured browserLogger when no options passed
        const angularLog = createAngularLogger();
        angularLog.info("From Angular");
        expect(mem.entries).toHaveLength(2);

        // Standalone createBrowserLogger stays isolated
        const isolatedMem = new MemoryTransport();
        const isolated = createBrowserLogger({ service: "other", transports: [isolatedMem] });
        isolated.info("Local");
        expect(mem.entries).toHaveLength(2);
        expect(isolatedMem.entries).toHaveLength(1);
    });

    it("framework adapters default to the global configured logger when `logger` option is omitted", async () => {
        const mem = new MemoryTransport();

        // Register middlewares BEFORE calling configureLogger to verify dynamic global lookup
        const expressHttp = createExpressHttpLoggerMiddleware();
        const expressErr = createExpressErrorLoggerMiddleware();
        const honoMw = createHonoLoggerMiddleware();
        const koaMw = createKoaLoggerMiddleware();
        const nestLogger = createNestLogger();

        configureLogger({
            service: "global-api",
            level: "info",
            transports: [mem],
        });

        // Express HTTP
        let finishCb: (() => void) | undefined;
        expressHttp(
            { method: "GET", url: "/healthz", headers: {} },
            {
                statusCode: 200,
                on: (ev, cb) => {
                    if (ev === "finish") finishCb = cb;
                },
            },
            vi.fn(),
        );
        finishCb?.();

        // Express Error
        expressErr(new Error("boom"), { method: "POST", url: "/fail", headers: {} }, { statusCode: 500 }, vi.fn());

        // Hono
        await honoMw(
            {
                req: { method: "GET", url: "/hono", path: "/hono", header: () => undefined },
                res: { status: 200 },
                header: vi.fn(),
            },
            async () => undefined,
        );

        // Koa
        await koaMw(
            { method: "GET", url: "/koa", status: 201, headers: {}, set: vi.fn() },
            async () => undefined,
        );

        // NestJS
        nestLogger.log("Nest ready", "Bootstrap");

        expect(mem.entries).toHaveLength(5);
        expect(mem.entries.every((e) => e.record.service === "global-api")).toBe(true);
    });
});
