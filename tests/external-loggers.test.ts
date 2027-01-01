import { describe, expect, it, vi } from "vitest";
import { createLogger } from "../src/core/logger.js";
import { MemoryTransport } from "../src/transports/memory.js";
import { asPinoLogger, createPinoTransport } from "../src/adapters/pino.js";
import { asWinstonLogger, createWinstonTransport } from "../src/adapters/winston.js";
import { asOtelLogger, createOtelTransport, type OtelLogRecordLike } from "../src/adapters/otel.js";
import { asConsolaLogger, createConsolaTransport } from "../src/adapters/consola.js";
import { asBunyanLogger, createBunyanTransport } from "../src/adapters/bunyan.js";
import { asLog4jsLogger, createLog4jsTransport } from "../src/adapters/log4js.js";
import { createFastifyLoggerInstance } from "../src/adapters/fastify.js";

describe("External logger adapters (Transport + Bridge)", () => {
    it("supports PinoTransport (with secret redaction) and asPinoLogger bridge", async () => {
        const pinoSpy = {
            trace: vi.fn(),
            debug: vi.fn(),
            info: vi.fn(),
            warn: vi.fn(),
            error: vi.fn(),
            fatal: vi.fn(),
            flush: vi.fn(),
        };

        const coLogger = createLogger({
            service: "billing",
            level: "trace",
            transports: [createPinoTransport({ pino: pinoSpy })],
        });

        coLogger.info("Invoice created", { apiKey: "secret-123", amount: 50 });
        expect(pinoSpy.info).toHaveBeenCalledTimes(1);
        const [payload, msg] = pinoSpy.info.mock.calls[0]!;
        expect(msg).toBe("Invoice created");
        expect(payload.service).toBe("billing");
        expect(payload.apiKey).toBe("[REDACTED]");
        expect(payload.amount).toBe(50);

        await coLogger.flush();
        expect(pinoSpy.flush).toHaveBeenCalledTimes(1);

        // Bridge: Pino -> CoLogger
        const mem = new MemoryTransport();
        const sink = createLogger({ service: "api", level: "trace", transports: [mem] });
        const pinoBridge = asPinoLogger(sink);
        pinoBridge.info({ orderId: "o-1" }, "Order accepted");
        pinoBridge.child({ module: "worker" }).error(new Error("Boom"), "Worker failed");

        expect(mem.records).toHaveLength(2);
        expect(mem.records[0]?.message).toBe("Order accepted");
        expect(mem.records[0]?.context?.["orderId"]).toBe("o-1");
        expect(mem.records[1]?.level).toBe("error");
        expect(mem.records[1]?.error?.message).toBe("Boom");

        // Fastify bridge helper
        const fastifyLogger = createFastifyLoggerInstance(sink);
        fastifyLogger.warn("Slow query");
        expect(mem.records[2]?.level).toBe("warn");
    });

    it("supports WinstonTransport (level mapping + fatal flag) and asWinstonLogger bridge", () => {
        const winstonSpy = {
            log: vi.fn(),
            close: vi.fn(),
        };

        const coLogger = createLogger({
            service: "auth",
            level: "trace",
            transports: [createWinstonTransport({ winston: winstonSpy })],
        });

        coLogger.trace("Checking cache");
        coLogger.fatal("DB unreachable");

        expect(winstonSpy.log).toHaveBeenNthCalledWith(
            1,
            "silly",
            "Checking cache",
            expect.objectContaining({ service: "auth" }),
        );
        expect(winstonSpy.log).toHaveBeenNthCalledWith(
            2,
            "error",
            "DB unreachable",
            expect.objectContaining({ fatal: true }),
        );

        // Bridge: Winston -> CoLogger
        const mem = new MemoryTransport();
        const sink = createLogger({ level: "trace", transports: [mem] });
        const winstonBridge = asWinstonLogger(sink);
        winstonBridge.silly("Silly detail");
        winstonBridge.log({ level: "warning", message: "High memory", usage: 92 });

        expect(mem.records[0]?.level).toBe("trace");
        expect(mem.records[1]?.level).toBe("warn");
        expect(mem.records[1]?.context?.["usage"]).toBe(92);
    });

    it("supports OtelTransport (OTEL severity + exception attributes) and asOtelLogger bridge", () => {
        const emitted: OtelLogRecordLike[] = [];
        const coLogger = createLogger({
            service: "payments",
            level: "trace",
            transports: [
                createOtelTransport({
                    otelLogger: { emit: (rec) => emitted.push(rec) },
                    defaultAttributes: { "cloud.region": "us-east-1" },
                }),
            ],
        });

        coLogger.error(new Error("Gateway timeout"), "Charge failed");
        expect(emitted).toHaveLength(1);
        expect(emitted[0]?.severityNumber).toBe(17);
        expect(emitted[0]?.body).toBe("Charge failed");
        expect(emitted[0]?.attributes?.["service.name"]).toBe("payments");
        expect(emitted[0]?.attributes?.["cloud.region"]).toBe("us-east-1");
        expect(emitted[0]?.attributes?.["exception.message"]).toBe("Gateway timeout");

        // Bridge: OTEL -> CoLogger
        const mem = new MemoryTransport();
        const sink = createLogger({ level: "trace", transports: [mem] });
        const otelBridge = asOtelLogger(sink);
        otelBridge.emit({
            severityNumber: 13,
            body: "Rate limit near threshold",
            attributes: { remaining: 5 },
        });
        expect(mem.records[0]?.level).toBe("warn");
        expect(mem.records[0]?.context?.["remaining"]).toBe(5);
    });

    it("supports ConsolaTransport (withTag) and asConsolaLogger bridge", () => {
        const infoSpy = vi.fn();
        const withTagSpy = vi.fn(() => ({ info: infoSpy }));

        const coLogger = createLogger({
            service: "cli",
            module: "builder",
            level: "trace",
            transports: [createConsolaTransport({ consola: { info: infoSpy, withTag: withTagSpy } })],
        });

        coLogger.info("Build complete", { files: 12 });
        expect(withTagSpy).toHaveBeenCalledWith("builder");
        expect(infoSpy).toHaveBeenCalledWith(
            "Build complete",
            expect.objectContaining({ files: 12 }),
        );

        const mem = new MemoryTransport();
        const sink = createLogger({ level: "trace", transports: [mem] });
        const consolaBridge = asConsolaLogger(sink);
        consolaBridge.withTag("router").success("Routes ready", { count: 8 });
        expect(mem.records[0]?.module).toBe("router");
        expect(mem.records[0]?.level).toBe("info");
        expect(mem.records[0]?.context?.["count"]).toBe(8);
    });

    it("supports BunyanTransport & Log4jsTransport and their bridges", () => {
        const bunyanSpy = {
            trace: vi.fn(),
            debug: vi.fn(),
            info: vi.fn(),
            warn: vi.fn(),
            error: vi.fn(),
            fatal: vi.fn(),
        };
        const log4jsSpy = {
            trace: vi.fn(),
            debug: vi.fn(),
            info: vi.fn(),
            warn: vi.fn(),
            error: vi.fn(),
            fatal: vi.fn(),
        };

        const coLogger = createLogger({
            service: "legacy-bridge",
            level: "trace",
            transports: [
                createBunyanTransport({ bunyan: bunyanSpy }),
                createLog4jsTransport({ log4js: log4jsSpy }),
            ],
        });

        coLogger.warn("Deprecated endpoint", { route: "/v1/old" });
        expect(bunyanSpy.warn).toHaveBeenCalledWith(
            expect.objectContaining({ route: "/v1/old" }),
            "Deprecated endpoint",
        );
        expect(log4jsSpy.warn).toHaveBeenCalledWith(
            "Deprecated endpoint",
            expect.objectContaining({ route: "/v1/old" }),
        );

        const mem = new MemoryTransport();
        const sink = createLogger({ level: "trace", transports: [mem] });
        const bunyanBridge = asBunyanLogger(sink);
        const log4jsBridge = asLog4jsLogger(sink);

        bunyanBridge.info({ job: "sync" }, "Job started");
        log4jsBridge.mark("Audit checkpoint", { step: 2 });

        expect(mem.records).toHaveLength(2);
        expect(mem.records[0]?.message).toBe("Job started");
        expect(mem.records[1]?.message).toBe("Audit checkpoint");
        expect(mem.records[1]?.context?.["step"]).toBe(2);
    });
});
