import { randomUUID } from "node:crypto";
import { defaultLogContext, type LogContextStore } from "../context/store.js";
import { logger as defaultLogger } from "../core/logger.js";
import { elapsedMsSince } from "../time.js";
import type { LogContext, Logger, LogLevel, LogMeta } from "../types.js";
import {
    attachFinishOrCloseListener,
    resolveAdapterRedactor,
    sanitizeCorrelationId,
} from "./shared.js";

export type NestLogLevel = "log" | "error" | "warn" | "debug" | "verbose" | "fatal";

/**
 * Injection token symbol for registering `@co-company/logger` in NestJS DI containers.
 */
export const CO_LOGGER_TOKEN = Symbol.for("@co-company/logger");

/**
 * Structural equivalent of `@nestjs/common` `LoggerService` so this adapter
 * works directly with `NestFactory.create(AppModule, { logger: new NestLoggerAdapter(...) })`
 * without requiring `@nestjs/common` as a runtime dependency.
 */
export interface NestLoggerServiceLike {
    log(message: unknown, ...optionalParams: unknown[]): void;
    error(message: unknown, ...optionalParams: unknown[]): void;
    warn(message: unknown, ...optionalParams: unknown[]): void;
    debug?(message: unknown, ...optionalParams: unknown[]): void;
    verbose?(message: unknown, ...optionalParams: unknown[]): void;
    fatal?(message: unknown, ...optionalParams: unknown[]): void;
    setLogLevels?(levels: NestLogLevel[]): void;
}

const NEST_TO_CORE_LEVEL: Readonly<Record<NestLogLevel, LogLevel>> = {
    verbose: "trace",
    debug: "debug",
    log: "info",
    warn: "warn",
    error: "error",
    fatal: "fatal",
};

const LEVEL_PRIORITY: readonly LogLevel[] = ["trace", "debug", "info", "warn", "error", "fatal"];

function formatMessage(message: unknown): string {
    if (typeof message === "string") {
        return message;
    }
    if (message instanceof Error) {
        return message.message || message.name;
    }
    try {
        return JSON.stringify(message);
    } catch {
        return String(message);
    }
}

export class NestLoggerAdapter implements NestLoggerServiceLike {
    private readonly logger: Logger;

    constructor(logger: Logger = defaultLogger) {
        this.logger = logger;
    }

    log(message: unknown, ...optionalParams: unknown[]): void {
        this.dispatch("info", message, optionalParams);
    }

    warn(message: unknown, ...optionalParams: unknown[]): void {
        this.dispatch("warn", message, optionalParams);
    }

    debug(message: unknown, ...optionalParams: unknown[]): void {
        this.dispatch("debug", message, optionalParams);
    }

    verbose(message: unknown, ...optionalParams: unknown[]): void {
        this.dispatch("trace", message, optionalParams);
    }

    fatal(message: unknown, ...optionalParams: unknown[]): void {
        this.dispatchError("fatal", message, optionalParams);
    }

    error(message: unknown, ...optionalParams: unknown[]): void {
        this.dispatchError("error", message, optionalParams);
    }

    setLogLevels(levels: NestLogLevel[]): void {
        if (levels.length === 0) {
            this.logger.setLevel("silent");
            return;
        }
        const mapped = levels.map((lvl) => NEST_TO_CORE_LEVEL[lvl]);
        const lowest = LEVEL_PRIORITY.find((lvl) => mapped.includes(lvl)) ?? "info";
        this.logger.setLevel(lowest);
    }

    private dispatch(level: LogLevel, message: unknown, optionalParams: unknown[]): void {
        const { targetLogger, meta } = this.extractContextAndMeta(optionalParams);
        if (message instanceof Error) {
            targetLogger[level](message.message, { ...meta, err: message });
            return;
        }
        const msg = formatMessage(message);
        if (Object.keys(meta).length > 0) {
            targetLogger[level](msg, meta);
        } else {
            targetLogger[level](msg);
        }
    }

    private dispatchError(
        level: "error" | "fatal",
        message: unknown,
        optionalParams: unknown[],
    ): void {
        let contextName: string | undefined;
        let stack: string | undefined;
        let extraMeta: LogMeta = {};
        let errObj: Error | undefined = message instanceof Error ? message : undefined;

        if (optionalParams.length === 1) {
            const first = optionalParams[0];
            if (typeof first === "string") {
                if (first.includes("\n") && first.includes("at ")) {
                    stack = first;
                } else {
                    contextName = first;
                }
            } else if (first instanceof Error) {
                errObj = first;
            } else if (typeof first === "object" && first !== null) {
                extraMeta = { ...(first as LogMeta) };
            }
        } else if (optionalParams.length >= 2) {
            const last = optionalParams[optionalParams.length - 1];
            const rest = optionalParams.slice(0, -1);
            if (typeof last === "string") {
                contextName = last;
            }
            for (const item of rest) {
                if (item instanceof Error && !errObj) {
                    errObj = item;
                } else if (typeof item === "string" && !stack) {
                    stack = item;
                } else if (typeof item === "object" && item !== null) {
                    extraMeta = { ...extraMeta, ...(item as LogMeta) };
                }
            }
        }

        const targetLogger = contextName ? this.logger.child({ module: contextName }) : this.logger;
        const payload: Record<string, unknown> = { ...extraMeta };

        if (errObj) {
            payload.err = errObj;
        } else if (stack) {
            const synthetic = new Error(formatMessage(message));
            synthetic.stack = stack;
            payload.err = synthetic;
        }

        const msg = formatMessage(message);
        if (Object.keys(payload).length > 0) {
            targetLogger[level](msg, payload);
        } else {
            targetLogger[level](msg);
        }
    }

    private extractContextAndMeta(optionalParams: unknown[]): {
        readonly targetLogger: Logger;
        readonly meta: LogMeta;
    } {
        if (optionalParams.length === 0) {
            return { targetLogger: this.logger, meta: {} };
        }

        let contextName: string | undefined;
        let remaining = optionalParams;

        const last = optionalParams[optionalParams.length - 1];
        if (typeof last === "string" && last.trim().length > 0) {
            contextName = last.trim();
            remaining = optionalParams.slice(0, -1);
        }

        let meta: Record<string, unknown> = {};
        const extraArgs: unknown[] = [];

        for (const item of remaining) {
            if (item instanceof Error) {
                meta.err = item;
            } else if (typeof item === "object" && item !== null && !Array.isArray(item)) {
                meta = { ...meta, ...(item as LogMeta) };
            } else if (item !== undefined) {
                extraArgs.push(item);
            }
        }

        if (extraArgs.length > 0) {
            meta.args = extraArgs;
        }

        const targetLogger = contextName ? this.logger.child({ module: contextName }) : this.logger;
        return { targetLogger, meta };
    }
}

export function createNestLogger(logger: Logger = defaultLogger): NestLoggerAdapter {
    return new NestLoggerAdapter(logger);
}

// ─── NestJS Request Middleware, Interceptor & Exception Logging ──────

export interface NestHttpRequestLike {
    readonly method?: string;
    readonly originalUrl?: string;
    readonly url?: string;
    readonly headers?: Readonly<Record<string, string | string[] | undefined>>;
}

export interface NestHttpResponseLike {
    readonly statusCode?: number;
    readonly writableEnded?: boolean;
    setHeader?(name: string, value: string): unknown;
    header?(name: string, value: string): unknown;
    on?(event: "finish" | "close", listener: () => void): unknown;
}

export interface NestMiddlewareOptions {
    readonly logger?: Logger | undefined;
    readonly contextStore?: LogContextStore;
    readonly correlationHeader?: string;
    readonly validateUuid?: boolean;
    readonly extractContext?: (req: NestHttpRequestLike) => LogContext;
}

/**
 * Functional middleware compatible with NestJS `MiddlewareConsumer.apply(...)`
 * binding correlation context and logging completed HTTP requests with Temporal latency.
 */
export function createNestLoggerMiddleware(
    options: NestMiddlewareOptions = {},
): (req: NestHttpRequestLike, res: NestHttpResponseLike, next: () => void) => void {
    const targetLogger = options.logger ?? defaultLogger;
    const store = options.contextStore ?? defaultLogContext;
    const headerName = (options.correlationHeader ?? "x-correlation-id").toLowerCase();
    const redactor = resolveAdapterRedactor(targetLogger, true);

    return (req, res, next) => {
        const raw = req.headers?.[headerName];
        const rawStr = typeof raw === "string" ? raw : Array.isArray(raw) ? raw[0] : undefined;
        const correlationId =
            sanitizeCorrelationId(rawStr, { validateUuid: options.validateUuid ?? false }) ??
            randomUUID();

        res.setHeader?.(headerName, correlationId);
        res.header?.(headerName, correlationId);

        const startedAt = Temporal.Now.instant();
        const extra = options.extractContext?.(req);
        const context: LogContext = { ...(extra ?? {}), correlationId };

        store.run(context, () => {
            attachFinishOrCloseListener(res, () => {
                const statusCode = res.statusCode ?? 200;
                const method = req.method ?? "GET";
                const path = redactor.sanitizeUrl(req.originalUrl ?? req.url ?? "/");
                const durationMs = elapsedMsSince(startedAt);
                const level: LogLevel =
                    statusCode >= 500 ? "error" : statusCode >= 400 ? "warn" : "info";
                targetLogger[level](`${method} ${path}`, {
                    method,
                    path,
                    statusCode,
                    durationMs,
                });
            });
            next();
        });
    };
}

export interface NestExecutionContextLike {
    getClass?(): { readonly name?: string };
    getHandler?(): { readonly name?: string };
    switchToHttp(): {
        getRequest<T = NestHttpRequestLike>(): T;
        getResponse<T = NestHttpResponseLike>(): T;
    };
}

export interface NestObservableLike<T = unknown> {
    pipe(...operators: unknown[]): NestObservableLike<T>;
    subscribe?(observer: { next?: (v: T) => void; error?: (e: unknown) => void; complete?: () => void }): unknown;
}

export interface NestCallHandlerLike<T = unknown> {
    handle(): NestObservableLike<T>;
}

/**
 * Structural helper for NestJS `ExceptionFilter` implementations to log exceptions
 * consistently with handler/class metadata and sanitized request URL.
 */
export function logNestException(
    logger: Logger,
    exception: unknown,
    host: NestExecutionContextLike,
): void {
    const http = host.switchToHttp();
    const req = http.getRequest();
    const redactor = resolveAdapterRedactor(logger, true);
    const path = redactor.sanitizeUrl(req?.originalUrl ?? req?.url ?? "/");
    const method = req?.method ?? "UNKNOWN";
    const statusCode =
        typeof exception === "object" &&
        exception !== null &&
        "getStatus" in exception &&
        typeof (exception as { getStatus: unknown }).getStatus === "function"
            ? Number((exception as { getStatus(): number }).getStatus())
            : 500;

    const moduleName = host.getClass?.()?.name;
    const scoped = moduleName ? logger.child({ module: moduleName }) : logger;
    const level: LogLevel = statusCode >= 500 ? "error" : "warn";

    scoped[level](`Exception in ${method} ${path}`, {
        method,
        path,
        statusCode,
        handler: host.getHandler?.()?.name,
        err: exception,
    });
}
