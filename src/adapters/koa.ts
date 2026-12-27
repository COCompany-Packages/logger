import { randomUUID } from "node:crypto";
import { defaultLogContext, type LogContextStore } from "../context/store.js";
import { logger as defaultLogger } from "../core/logger.js";
import { elapsedMsSince } from "../time.js";
import type { Logger, LogLevel } from "../types.js";
import { resolveAdapterRedactor, sanitizeCorrelationId } from "./shared.js";

/**
 * Structural Koa Context interface (zero runtime Koa dependency).
 */
export interface KoaContextLike {
    readonly method: string;
    readonly url: string;
    readonly path?: string;
    readonly status: number;
    readonly headers: Readonly<Record<string, string | string[] | undefined>>;
    set(field: string, value: string): void;
}

export type KoaNext = () => Promise<unknown>;

export interface KoaLoggerMiddlewareOptions {
    readonly logger?: Logger | undefined;
    readonly contextStore?: LogContextStore;
    readonly correlationHeader?: string;
    readonly validateUuid?: boolean;
    readonly skip?: (ctx: KoaContextLike) => boolean;
}

/**
 * Koa middleware binding correlation context, measuring Temporal request latency,
 * and logging structured HTTP requests and unhandled errors.
 */
export function createKoaLoggerMiddleware(
    options: KoaLoggerMiddlewareOptions = {},
): (ctx: KoaContextLike, next: KoaNext) => Promise<void> {
    const targetLogger = options.logger ?? defaultLogger;
    const store = options.contextStore ?? defaultLogContext;
    const headerName = (options.correlationHeader ?? "x-correlation-id").toLowerCase();
    const redactor = resolveAdapterRedactor(targetLogger, true);

    return async (ctx, next) => {
        const raw = ctx.headers[headerName];
        const rawStr = typeof raw === "string" ? raw : Array.isArray(raw) ? raw[0] : undefined;
        const correlationId =
            sanitizeCorrelationId(rawStr, { validateUuid: options.validateUuid ?? false }) ??
            randomUUID();
        ctx.set(headerName, correlationId);

        const startedAt = Temporal.Now.instant();
        const safePath = redactor.sanitizeUrl(ctx.url);

        await store.run({ correlationId }, async () => {
            try {
                await next();
                if (!options.skip?.(ctx)) {
                    const durationMs = elapsedMsSince(startedAt);
                    const level: LogLevel =
                        ctx.status >= 500 ? "error" : ctx.status >= 400 ? "warn" : "info";
                    targetLogger[level](`${ctx.method} ${safePath}`, {
                        method: ctx.method,
                        path: safePath,
                        statusCode: ctx.status,
                        durationMs,
                    });
                }
            } catch (err) {
                const durationMs = elapsedMsSince(startedAt);
                targetLogger.error(`Unhandled Koa error in ${ctx.method} ${safePath}`, {
                    method: ctx.method,
                    path: safePath,
                    durationMs,
                    err,
                });
                throw err;
            }
        });
    };
}
