import { randomUUID } from "node:crypto";
import { defaultLogContext, type LogContextStore } from "../context/store.js";
import { createRedactor } from "../security/redactor.js";
import { elapsedMsSince } from "../time.js";
import type { Logger, LogLevel } from "../types.js";

/**
 * Structural Hono Context interface (zero runtime Hono dependency).
 */
export interface HonoContextLike {
    readonly req: {
        readonly method: string;
        readonly url: string;
        readonly path: string;
        header(name: string): string | undefined;
    };
    readonly res: {
        readonly status: number;
    };
    header(name: string, value: string): void;
}

export type HonoNext = () => Promise<void>;

export interface HonoLoggerMiddlewareOptions {
    readonly logger: Logger;
    readonly contextStore?: LogContextStore;
    readonly correlationHeader?: string;
    readonly skip?: (c: HonoContextLike) => boolean;
}

/**
 * Hono middleware binding correlation context, measuring Temporal latency,
 * and logging structured HTTP requests and errors.
 */
export function createHonoLoggerMiddleware(
    options: HonoLoggerMiddlewareOptions,
): (c: HonoContextLike, next: HonoNext) => Promise<void> {
    const store = options.contextStore ?? defaultLogContext;
    const headerName = (options.correlationHeader ?? "x-correlation-id").toLowerCase();
    const redactor = createRedactor({ redactUrls: true });

    return async (c, next) => {
        const incoming = c.req.header(headerName)?.trim();
        const correlationId = incoming || randomUUID();
        c.header(headerName, correlationId);

        const startedAt = Temporal.Now.instant();
        const safePath = redactor.sanitizeUrl(c.req.url);

        await store.run({ correlationId }, async () => {
            try {
                await next();
                if (!options.skip?.(c)) {
                    const statusCode = c.res.status;
                    const durationMs = elapsedMsSince(startedAt);
                    const level: LogLevel =
                        statusCode >= 500 ? "error" : statusCode >= 400 ? "warn" : "info";
                    options.logger[level](`${c.req.method} ${safePath}`, {
                        method: c.req.method,
                        path: safePath,
                        statusCode,
                        durationMs,
                    });
                }
            } catch (err) {
                const durationMs = elapsedMsSince(startedAt);
                options.logger.error(`Unhandled Hono error in ${c.req.method} ${safePath}`, {
                    method: c.req.method,
                    path: safePath,
                    durationMs,
                    err,
                });
                throw err;
            }
        });
    };
}
