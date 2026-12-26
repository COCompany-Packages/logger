import { randomUUID } from "node:crypto";
import { defaultLogContext, type LogContextStore } from "../context/store.js";
import { logger as defaultLogger } from "../core/logger.js";
import { createRedactor } from "../security/redactor.js";
import { elapsedMsSince } from "../time.js";
import type { LogContext, Logger, LogLevel } from "../types.js";

/**
 * Structural Fastify interfaces so this adapter requires ZERO runtime Fastify dependency.
 */
export interface FastifyRequestLike {
    readonly id?: string;
    readonly method: string;
    readonly url: string;
    readonly ip?: string;
    readonly headers: Readonly<Record<string, string | string[] | undefined>>;
}

export interface FastifyReplyLike {
    readonly statusCode: number;
    header(name: string, value: string): unknown;
}

export interface FastifyInstanceLike {
    addHook(
        name: "onRequest",
        hook: (request: FastifyRequestLike, reply: FastifyReplyLike, done: (err?: Error) => void) => void,
    ): unknown;
    addHook(
        name: "onResponse",
        hook: (request: FastifyRequestLike, reply: FastifyReplyLike, done: (err?: Error) => void) => void,
    ): unknown;
    addHook(
        name: "onError",
        hook: (
            request: FastifyRequestLike,
            reply: FastifyReplyLike,
            error: Error,
            done: () => void,
        ) => void,
    ): unknown;
}

export interface FastifyLoggerPluginOptions {
    readonly logger?: Logger | undefined;
    readonly contextStore?: LogContextStore;
    readonly correlationHeader?: string;
    readonly skip?: (request: FastifyRequestLike) => boolean;
}

/**
 * Registers Fastify lifecycle hooks (`onRequest`, `onResponse`, `onError`) for
 * correlation ID propagation, Temporal latency measurement, and structured error logging.
 */
export function registerFastifyLoggerHooks(
    fastify: FastifyInstanceLike,
    options: FastifyLoggerPluginOptions = {},
): void {
    const targetLogger = options.logger ?? defaultLogger;
    const store = options.contextStore ?? defaultLogContext;
    const headerName = (options.correlationHeader ?? "x-correlation-id").toLowerCase();
    const redactor = createRedactor({ redactUrls: true });
    const startTimes = new WeakMap<FastifyRequestLike, Temporal.Instant>();

    fastify.addHook("onRequest", (request, reply, done) => {
        const raw = request.headers[headerName];
        const incoming = typeof raw === "string" ? raw.trim() : Array.isArray(raw) ? raw[0]?.trim() : undefined;
        const correlationId = incoming || request.id || randomUUID();

        reply.header(headerName, correlationId);
        startTimes.set(request, Temporal.Now.instant());

        const context: LogContext = { correlationId };
        store.run(context, () => {
            done();
        });
    });

    fastify.addHook("onResponse", (request, reply, done) => {
        if (!options.skip?.(request)) {
            const startedAt = startTimes.get(request) ?? Temporal.Now.instant();
            const durationMs = elapsedMsSince(startedAt);
            const path = redactor.sanitizeUrl(request.url);
            const level: LogLevel =
                reply.statusCode >= 500 ? "error" : reply.statusCode >= 400 ? "warn" : "info";
            targetLogger[level](`${request.method} ${path}`, {
                method: request.method,
                path,
                statusCode: reply.statusCode,
                durationMs,
            });
        }
        done();
    });

    fastify.addHook("onError", (request, _reply, error, done) => {
        const path = redactor.sanitizeUrl(request.url);
        targetLogger.error(`Unhandled Fastify error in ${request.method} ${path}`, {
            method: request.method,
            path,
            err: error,
        });
        done();
    });
}
