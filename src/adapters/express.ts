import { randomUUID } from "node:crypto";
import { defaultLogContext, type LogContextStore } from "../context/store.js";
import { logger as defaultLogger } from "../core/logger.js";
import { createRedactor } from "../security/redactor.js";
import { elapsedMsSince } from "../time.js";
import type { LogContext, Logger, LogLevel } from "../types.js";

/**
 * Structural Express-compatible interfaces so this adapter introduces ZERO
 * runtime dependency on `express`.
 */
export interface ExpressRequestLike {
    readonly method: string;
    readonly path?: string;
    readonly originalUrl?: string;
    readonly url?: string;
    readonly ip?: string;
    readonly headers: Readonly<Record<string, string | string[] | undefined>>;
}

export interface ExpressResponseLike {
    readonly statusCode: number;
    setHeader?(name: string, value: string): unknown;
    on?(event: "finish" | "close", listener: () => void): unknown;
}

export type ExpressNextFunction = (err?: unknown) => void;

export type ExpressMiddleware = (
    req: ExpressRequestLike,
    res: ExpressResponseLike,
    next: ExpressNextFunction,
) => void;

export type ExpressErrorMiddleware = (
    err: unknown,
    req: ExpressRequestLike,
    res: ExpressResponseLike,
    next: ExpressNextFunction,
) => void;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readHeader(req: ExpressRequestLike, name: string): string | undefined {
    const raw = req.headers[name.toLowerCase()];
    if (typeof raw === "string") {
        const trimmed = raw.trim();
        return trimmed.length > 0 ? trimmed : undefined;
    }
    if (Array.isArray(raw) && typeof raw[0] === "string") {
        const trimmed = raw[0].trim();
        return trimmed.length > 0 ? trimmed : undefined;
    }
    return undefined;
}

export interface ExpressContextMiddlewareOptions {
    readonly contextStore?: LogContextStore;
    readonly correlationHeader?: string;
    readonly validateUuid?: boolean;
    readonly generateId?: () => string;
    readonly extractContext?: (req: ExpressRequestLike) => LogContext;
}

/**
 * Binds correlationId (and any custom request metadata) into AsyncLocalStorage
 * for the full lifecycle of an Express request.
 */
export function createExpressContextMiddleware(
    options: ExpressContextMiddlewareOptions = {},
): ExpressMiddleware {
    const store = options.contextStore ?? defaultLogContext;
    const headerName = (options.correlationHeader ?? "x-correlation-id").toLowerCase();
    const validateUuid = options.validateUuid ?? true;
    const generateId = options.generateId ?? (() => randomUUID());

    return (req, res, next) => {
        const incoming = readHeader(req, headerName);
        const validIncoming =
            incoming !== undefined && (!validateUuid || UUID_REGEX.test(incoming));
        const correlationId = validIncoming ? incoming : generateId();

        res.setHeader?.(headerName, correlationId);

        const extra = options.extractContext ? options.extractContext(req) : undefined;
        const context: LogContext = {
            ...(extra ?? {}),
            correlationId,
        };

        store.run(context, () => {
            next();
        });
    };
}

export interface ExpressHttpLoggerOptions {
    readonly logger?: Logger | undefined;
    readonly skip?: (req: ExpressRequestLike, res: ExpressResponseLike) => boolean;
    readonly customLogLevel?: (req: ExpressRequestLike, res: ExpressResponseLike) => LogLevel;
    readonly includeIp?: boolean;
    readonly includeUserAgent?: boolean;
    readonly sanitizeQuery?: boolean;
}

/**
 * Logs completed HTTP requests on `res.on("finish")` with sanitized path/query,
 * method, statusCode, and latency in milliseconds.
 */
export function createExpressHttpLoggerMiddleware(
    options: ExpressHttpLoggerOptions = {},
): ExpressMiddleware {
    const logger = options.logger ?? defaultLogger;
    const includeIp = options.includeIp ?? false;
    const includeUserAgent = options.includeUserAgent ?? false;
    const sanitizeQuery = options.sanitizeQuery ?? true;
    const redactor = createRedactor({ redactUrls: sanitizeQuery });

    const levelSelector =
        options.customLogLevel ??
        ((_req: ExpressRequestLike, res: ExpressResponseLike): LogLevel => {
            if (res.statusCode >= 500) return "error";
            if (res.statusCode >= 400) return "warn";
            return "info";
        });

    return (req, res, next) => {
        const startedAt = Temporal.Now.instant();

        if (typeof res.on === "function") {
            res.on("finish", () => {
                if (options.skip?.(req, res)) {
                    return;
                }

                const durationMs = elapsedMsSince(startedAt);
                const rawPath = req.originalUrl ?? req.url ?? req.path ?? "/";
                const safePath = sanitizeQuery ? redactor.sanitizeUrl(rawPath) : rawPath;
                const level = levelSelector(req, res);

                const payload: Record<string, unknown> = {
                    method: req.method,
                    path: safePath,
                    statusCode: res.statusCode,
                    durationMs,
                };

                if (includeIp && req.ip) {
                    payload.ip = req.ip;
                }
                if (includeUserAgent) {
                    const ua = readHeader(req, "user-agent");
                    if (ua) payload.userAgent = ua;
                }

                logger[level](`${req.method} ${safePath}`, payload);
            });
        }

        next();
    };
}

export interface ExpressErrorLoggerOptions {
    readonly logger?: Logger | undefined;
    readonly isOperationalError?: (err: unknown) => boolean;
}

/**
 * Express error-logging middleware that logs errors with structured request metadata
 * and delegates response rendering to the next error handler.
 */
export function createExpressErrorLoggerMiddleware(
    options: ExpressErrorLoggerOptions = {},
): ExpressErrorMiddleware {
    const logger = options.logger ?? defaultLogger;
    const { isOperationalError } = options;
    const redactor = createRedactor({ redactUrls: true });

    return (err, req, _res, next) => {
        const rawPath = req.originalUrl ?? req.url ?? req.path ?? "/";
        const safePath = redactor.sanitizeUrl(rawPath);
        const operational = isOperationalError?.(err) ?? false;

        if (operational) {
            logger.warn("Handled application error", {
                method: req.method,
                path: safePath,
                error: err,
            });
        } else {
            logger.error("Unhandled error in HTTP request", {
                method: req.method,
                path: safePath,
                err,
            });
        }

        next(err);
    };
}
