import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createLogger, LogContextStore, MemoryTransport } from "../dist/esm/index.js";
import { registerFastifyLoggerHooks } from "../dist/esm/adapters/fastify.js";
import { createHonoLoggerMiddleware } from "../dist/esm/adapters/hono.js";
import { createKoaLoggerMiddleware } from "../dist/esm/adapters/koa.js";
import { createNestLoggerMiddleware, logNestException } from "../dist/esm/adapters/nestjs.js";

describe("@co-company/logger — Fastify, Koa, Hono, and NestJS HTTP Adapters", () => {
    it("supports NestJS request middleware and exception logging", () => {
        const store = new LogContextStore();
        const memory = new MemoryTransport();
        const logger = createLogger({ level: "info", format: "json", contextStore: store, transports: [memory] });

        const mw = createNestLoggerMiddleware({ logger, contextStore: store });
        let finishCb: (() => void) | undefined;
        const headers: Record<string, string> = {};

        mw(
            { method: "GET", originalUrl: "/v1/orders?token=secret", headers: { "x-correlation-id": "nest-corr-1" } },
            {
                statusCode: 201,
                setHeader: (k, v) => {
                    headers[k] = v;
                },
                on: (_ev, cb) => {
                    finishCb = cb;
                },
            },
            () => {
                finishCb?.();
                logNestException(logger, new Error("DB down"), {
                    getClass: () => ({ name: "OrdersController" }),
                    getHandler: () => ({ name: "createOrder" }),
                    switchToHttp: () => ({
                        getRequest: () => ({ method: "POST", url: "/v1/orders" }),
                        getResponse: () => ({ statusCode: 500 }),
                    }) as never,
                });
            },
        );

        assert.equal(headers["x-correlation-id"], "nest-corr-1");
        assert.equal(memory.records.length, 2);
        assert.ok(memory.records[0]?.message.includes("token=[REDACTED]"));
        assert.equal(memory.records[1]?.module, "OrdersController");
    });

    it("supports Fastify lifecycle hooks (onRequest, onResponse, onError)", () => {
        const store = new LogContextStore();
        const memory = new MemoryTransport();
        const logger = createLogger({ level: "info", format: "json", contextStore: store, transports: [memory] });

        const hooks: Record<string, (...args: any[]) => void> = {};
        registerFastifyLoggerHooks(
            {
                addHook: (name, fn) => {
                    hooks[name] = fn;
                },
            },
            { logger, contextStore: store },
        );

        const req = { method: "GET", url: "/items?api_key=abc", headers: {} };
        const reply = { statusCode: 200, header: () => undefined };
        hooks.onRequest?.(req, reply, () => {
            hooks.onResponse?.(req, reply, () => undefined);
            hooks.onError?.(req, reply, new Error("Fastify crash"), () => undefined);
        });

        assert.equal(memory.records.length, 2);
        assert.ok(memory.records[0]?.message.includes("api_key=[REDACTED]"));
        assert.equal(memory.records[1]?.error?.message, "Fastify crash");
    });

    it("supports Koa and Hono async middlewares with Temporal latency", async () => {
        const store = new LogContextStore();
        const memory = new MemoryTransport();
        const logger = createLogger({ level: "info", format: "json", contextStore: store, transports: [memory] });

        const koaMw = createKoaLoggerMiddleware({ logger, contextStore: store });
        const koaHeaders: Record<string, string> = {};
        await koaMw(
            {
                method: "DELETE",
                url: "/sessions/1",
                status: 204,
                headers: { "x-correlation-id": "koa-1" },
                set: (k, v) => {
                    koaHeaders[k] = v;
                },
            },
            async () => undefined,
        );
        assert.equal(koaHeaders["x-correlation-id"], "koa-1");

        const honoMw = createHonoLoggerMiddleware({ logger, contextStore: store });
        const honoHeaders: Record<string, string> = {};
        await honoMw(
            {
                req: {
                    method: "PATCH",
                    url: "https://edge.co/v1/users?token=secret123",
                    path: "/v1/users",
                    header: () => "hono-1",
                },
                res: { status: 200 },
                header: (k, v) => {
                    honoHeaders[k] = v;
                },
            },
            async () => undefined,
        );
        assert.equal(honoHeaders["x-correlation-id"], "hono-1");
        assert.equal(memory.records.length, 2);
        assert.equal(memory.records[0]?.correlationId, "koa-1");
        assert.equal(memory.records[1]?.correlationId, "hono-1");
        assert.ok(memory.records[1]?.message.includes("token=[REDACTED]"));

        // Unsafe correlation headers with CR/LF must be replaced with a generated safe ID
        const injectedHeaders: Record<string, string> = {};
        await koaMw(
            {
                method: "GET",
                url: "/safe",
                status: 200,
                headers: { "x-correlation-id": "bad\r\nid\nforged" },
                set: (k, v) => {
                    injectedHeaders[k] = v;
                },
            },
            async () => undefined,
        );
        assert.ok(injectedHeaders["x-correlation-id"]);
        assert.ok(!injectedHeaders["x-correlation-id"]?.includes("\n"));
        assert.notEqual(injectedHeaders["x-correlation-id"], "bad\r\nid\nforged");
    });
});
