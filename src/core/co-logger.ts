import { LEVEL_SEVERITY, LEVEL_VALUES, shouldLog } from "../levels.js";
import type { Redactor } from "../security/redactor.js";
import {
    serializeError,
    serializeValue,
    type ResolvedSerializationOptions,
} from "../serialization/serializer.js";
import { formatTimestamp } from "../time.js";
import type {
    ContextStoreReader,
    JsonSchemaPreset,
    LogEnvironment,
    LogFormatter,
    Logger,
    LogInterceptor,
    LogInterceptorDisposer,
    LogInterceptorMatcher,
    LogLevel,
    LogLevelWithSilent,
    LogMeta,
    LogOutputFormat,
    LogRecord,
    LogTransport,
    SerializedError,
    TimestampFormat,
} from "../types.js";

export const INTERNAL_REDACTOR = Symbol.for("@co-company/logger/internal-redactor");

const RESERVED_TOP_LEVEL_CONTEXT_KEYS = new Set([
    "correlationId",
    "requestId",
    "traceId",
    "spanId",
    "tenantId",
    "userId",
]);

export interface SharedRuntime {
    readonly project: string | undefined;
    readonly version: string | undefined;
    readonly environment: LogEnvironment;
    readonly includeHostMetadata: boolean;
    readonly pid: number | undefined;
    readonly hostname: string | undefined;
    readonly timestamp: TimestampFormat;
    readonly jsonPreset: JsonSchemaPreset;
    readonly defaultFormatter: LogFormatter;
    readonly prettyFormatter: LogFormatter;
    readonly jsonFormatter: LogFormatter;
    readonly redactor: Redactor;
    readonly serialization: ResolvedSerializationOptions;
    transports: readonly LogTransport[];
    interceptors: LogInterceptor[];
    readonly contextStore: ContextStoreReader | undefined;
    readonly clock: () => Temporal.Instant;
    readonly onTransportError: (error: unknown, transportName: string) => void;
    level: LogLevelWithSilent;
}

interface NormalizedCall {
    readonly message: string;
    readonly meta: LogMeta | undefined;
    readonly error: Error | undefined;
}

function normalizeLogCall(first: string | LogMeta | Error, second?: LogMeta | string): NormalizedCall {
    if (first instanceof Error) {
        return {
            message: typeof second === "string" && second.length > 0 ? second : first.message || first.name,
            meta: undefined,
            error: first,
        };
    }

    if (typeof first === "string") {
        const meta =
            second !== undefined && typeof second === "object" && second !== null
                ? (second as LogMeta)
                : undefined;
        return {
            message: first,
            meta,
            error: undefined,
        };
    }

    const meta = first && typeof first === "object" ? first : undefined;
    const message = typeof second === "string" ? second : "";
    return {
        message,
        meta,
        error: undefined,
    };
}

function extractOptionalString(source: Record<string, unknown>, key: string): string | undefined {
    const val = source[key];
    return typeof val === "string" && val.trim().length > 0 ? val.trim() : undefined;
}

function resolveFormatter(
    format: LogOutputFormat | LogFormatter | undefined,
    runtime: SharedRuntime,
): LogFormatter {
    if (!format) {
        return runtime.defaultFormatter;
    }
    if (typeof format === "object" && typeof format.format === "function") {
        return format;
    }
    return format === "pretty" ? runtime.prettyFormatter : runtime.jsonFormatter;
}

export function matchesLogInterceptor(interceptor: LogInterceptor, record: LogRecord): boolean {
    const matcher = interceptor.match;
    if (!matcher) {
        return true;
    }
    if (typeof matcher === "function") {
        return matcher(record);
    }
    if (Array.isArray(matcher)) {
        return matcher.includes(record.level);
    }
    const rule = matcher as {
        readonly levels?: readonly LogLevel[] | undefined;
        readonly modules?: readonly string[] | undefined;
        readonly services?: readonly string[] | undefined;
    };
    if (rule.levels && !rule.levels.includes(record.level)) {
        return false;
    }
    if (rule.modules && (!record.module || !rule.modules.includes(record.module))) {
        return false;
    }
    if (rule.services && (!record.service || !rule.services.includes(record.service))) {
        return false;
    }
    return true;
}

export interface CustomLogInterceptorOptions {
    readonly name?: string | undefined;
    readonly match?: LogInterceptorMatcher | undefined;
}

/**
 * Convenience factory for building custom `LogInterceptor` objects.
 */
export function createLogInterceptor(
    onLog: (record: LogRecord) => LogRecord | false | void,
    options: CustomLogInterceptorOptions = {},
): LogInterceptor {
    return {
        ...(options.name !== undefined ? { name: options.name } : {}),
        ...(options.match !== undefined ? { match: options.match } : {}),
        onLog,
    };
}

/**
 * Runtime-agnostic structured logger implementation shared by Node.js and browser entrypoints.
 */
export class CoLogger implements Logger {
    private readonly runtime: SharedRuntime;
    private readonly bindings: LogMeta;
    readonly service: string | undefined;
    readonly module: string | undefined;

    readonly [INTERNAL_REDACTOR]: Redactor;

    constructor(
        runtime: SharedRuntime,
        options: {
            readonly service?: string | undefined;
            readonly module?: string | undefined;
            readonly bindings?: LogMeta | undefined;
        } = {},
    ) {
        this.runtime = runtime;
        this.service = options.service;
        this.module = options.module;
        this.bindings = options.bindings ? { ...options.bindings } : {};
        this[INTERNAL_REDACTOR] = runtime.redactor;
    }

    get level(): LogLevelWithSilent {
        return this.runtime.level;
    }

    get environment(): LogEnvironment {
        return this.runtime.environment;
    }

    isLevelEnabled(level: LogLevel): boolean {
        return shouldLog(level, this.runtime.level);
    }

    setLevel(level: LogLevelWithSilent): void {
        this.runtime.level = level;
    }

    setTransports(transports: readonly LogTransport[]): void {
        this.runtime.transports = [...transports];
    }

    silence(): void {
        this.runtime.level = "silent";
    }

    use(interceptor: LogInterceptor): LogInterceptorDisposer {
        this.runtime.interceptors.push(interceptor);
        return () => {
            this.removeInterceptor(interceptor);
        };
    }

    removeInterceptor(target: LogInterceptor | string): boolean {
        const index =
            typeof target === "string"
                ? this.runtime.interceptors.findIndex((item) => item.name === target)
                : this.runtime.interceptors.indexOf(target);
        if (index === -1) {
            return false;
        }
        this.runtime.interceptors.splice(index, 1);
        return true;
    }

    getInterceptors(): readonly LogInterceptor[] {
        return [...this.runtime.interceptors];
    }

    trace(message: string, context?: LogMeta): void;
    trace(context: LogMeta, message: string): void;
    trace(error: Error, message?: string): void;
    trace(first: string | LogMeta | Error, second?: LogMeta | string): void {
        this.emit("trace", first, second);
    }

    debug(message: string, context?: LogMeta): void;
    debug(context: LogMeta, message: string): void;
    debug(error: Error, message?: string): void;
    debug(first: string | LogMeta | Error, second?: LogMeta | string): void {
        this.emit("debug", first, second);
    }

    info(message: string, context?: LogMeta): void;
    info(context: LogMeta, message: string): void;
    info(error: Error, message?: string): void;
    info(first: string | LogMeta | Error, second?: LogMeta | string): void {
        this.emit("info", first, second);
    }

    warn(message: string, context?: LogMeta): void;
    warn(context: LogMeta, message: string): void;
    warn(error: Error, message?: string): void;
    warn(first: string | LogMeta | Error, second?: LogMeta | string): void {
        this.emit("warn", first, second);
    }

    error(message: string, context?: LogMeta): void;
    error(context: LogMeta, message: string): void;
    error(error: Error, message?: string): void;
    error(first: string | LogMeta | Error, second?: LogMeta | string): void {
        this.emit("error", first, second);
    }

    fatal(message: string, context?: LogMeta): void;
    fatal(context: LogMeta, message: string): void;
    fatal(error: Error, message?: string): void;
    fatal(first: string | LogMeta | Error, second?: LogMeta | string): void {
        this.emit("fatal", first, second);
    }

    child(bindings: LogMeta & { readonly module?: string; readonly service?: string }): Logger {
        const { module: nextModule, service: nextService, ...restBindings } = bindings;
        return new CoLogger(this.runtime, {
            service: nextService ?? this.service,
            module: nextModule ?? this.module,
            bindings: {
                ...this.bindings,
                ...restBindings,
            },
        });
    }

    async flush(): Promise<void> {
        const transports = [...this.runtime.transports];
        const results = await Promise.allSettled(
            transports.map(async (transport) => {
                if (typeof transport.flush === "function") {
                    await transport.flush();
                }
            }),
        );
        results.forEach((result, index) => {
            if (result.status === "rejected") {
                this.runtime.onTransportError(
                    result.reason,
                    transports[index]?.name ?? "unnamed-transport",
                );
            }
        });
    }

    async close(): Promise<void> {
        await this.flush();
        const transports = [...this.runtime.transports];
        const results = await Promise.allSettled(
            transports.map(async (transport) => {
                if (typeof transport.close === "function") {
                    await transport.close();
                }
            }),
        );
        results.forEach((result, index) => {
            if (result.status === "rejected") {
                this.runtime.onTransportError(
                    result.reason,
                    transports[index]?.name ?? "unnamed-transport",
                );
            }
        });
    }

    private emit(level: LogLevel, first: string | LogMeta | Error, second?: LogMeta | string): void {
        if (!this.isLevelEnabled(level)) {
            return;
        }

        const { message, meta, error: directError } = normalizeLogCall(first, second);
        const now = this.runtime.clock();
        const ambientContext = this.runtime.contextStore?.get();

        const merged: Record<string, unknown> = {
            ...this.bindings,
            ...(ambientContext ?? {}),
            ...(meta ?? {}),
        };

        const sanitizeField = (val: string | undefined): string | undefined =>
            val !== undefined ? this.runtime.redactor.sanitizeString(val) : undefined;

        const correlationId = sanitizeField(extractOptionalString(merged, "correlationId"));
        const requestId = sanitizeField(extractOptionalString(merged, "requestId"));
        const traceId = sanitizeField(extractOptionalString(merged, "traceId"));
        const spanId = sanitizeField(extractOptionalString(merged, "spanId"));
        const tenantId = sanitizeField(extractOptionalString(merged, "tenantId"));
        const userId = sanitizeField(extractOptionalString(merged, "userId"));

        let primaryError: Error | undefined = directError;
        let errorKeyToStrip: string | undefined;

        if (!primaryError) {
            if (merged.err instanceof Error) {
                primaryError = merged.err;
                errorKeyToStrip = "err";
            } else if (merged.error instanceof Error) {
                primaryError = merged.error;
                errorKeyToStrip = "error";
            }
        }

        const remainingRaw: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(merged)) {
            if (value === undefined) {
                continue;
            }
            if (RESERVED_TOP_LEVEL_CONTEXT_KEYS.has(key)) {
                continue;
            }
            if (key === errorKeyToStrip) {
                continue;
            }
            remainingRaw[key] = value;
        }

        const sanitizedMessage = this.runtime.redactor.sanitizeString(message);
        const serializedError: SerializedError | undefined = primaryError
            ? serializeError(
                  primaryError,
                  this.runtime.redactor,
                  this.runtime.serialization,
                  level,
              )
            : undefined;

        const serializedContext =
            Object.keys(remainingRaw).length > 0
                ? (serializeValue(
                      remainingRaw,
                      this.runtime.redactor,
                      this.runtime.serialization,
                      level,
                  ) as LogMeta)
                : undefined;

        const record: LogRecord = {
            timestamp: now,
            formattedTimestamp: formatTimestamp(now, this.runtime.timestamp),
            level,
            levelValue: LEVEL_VALUES[level],
            severity: LEVEL_SEVERITY[level],
            message: sanitizedMessage,
            environment: this.runtime.environment,
            ...(this.runtime.project !== undefined ? { project: this.runtime.project } : {}),
            ...(this.service !== undefined ? { service: this.service } : {}),
            ...(this.module !== undefined ? { module: this.module } : {}),
            ...(this.runtime.version !== undefined ? { version: this.runtime.version } : {}),
            ...(this.runtime.includeHostMetadata && this.runtime.pid !== undefined
                ? { pid: this.runtime.pid }
                : {}),
            ...(this.runtime.includeHostMetadata && this.runtime.hostname !== undefined
                ? { hostname: this.runtime.hostname }
                : {}),
            ...(correlationId !== undefined ? { correlationId } : {}),
            ...(requestId !== undefined ? { requestId } : {}),
            ...(traceId !== undefined ? { traceId } : {}),
            ...(spanId !== undefined ? { spanId } : {}),
            ...(tenantId !== undefined ? { tenantId } : {}),
            ...(userId !== undefined ? { userId } : {}),
            ...(serializedContext !== undefined && Object.keys(serializedContext).length > 0
                ? { context: serializedContext }
                : {}),
            ...(serializedError !== undefined ? { error: serializedError } : {}),
        };

        let currentRecord: LogRecord = record;

        for (const interceptor of this.runtime.interceptors) {
            if (!matchesLogInterceptor(interceptor, currentRecord)) {
                continue;
            }
            try {
                const decision = interceptor.onLog(currentRecord);
                if (decision === false) {
                    return;
                }
                if (decision && typeof decision === "object") {
                    currentRecord = decision;
                }
            } catch (interceptorErr) {
                this.runtime.onTransportError(
                    interceptorErr,
                    interceptor.name ?? "unnamed-interceptor",
                );
            }
        }

        const formattedCache = new Map<LogFormatter, string>();

        for (const transport of this.runtime.transports) {
            if (
                transport.minLevel !== undefined &&
                !shouldLog(currentRecord.level, transport.minLevel)
            ) {
                continue;
            }
            const formatter = resolveFormatter(transport.format, this.runtime);
            let formatted = formattedCache.get(formatter);
            if (formatted === undefined) {
                formatted = formatter.format(currentRecord);
                formattedCache.set(formatter, formatted);
            }
            try {
                transport.write(currentRecord, formatted);
            } catch (transportErr) {
                this.runtime.onTransportError(transportErr, transport.name ?? "unnamed-transport");
            }
        }
    }
}

/**
 * Creates a stable `Logger` proxy that always delegates dynamically to the active global logger.
 * Even `.child(...)` loggers created at module top-level BEFORE `configureLogger(...)` runs
 * automatically pick up the newly configured service, level, transports, and interceptors.
 */
export function createGlobalLoggerProxy(
    getActive: () => Logger,
    childBindings?: LogMeta & { readonly module?: string; readonly service?: string },
): Logger {
    let cachedActive: Logger | undefined;
    let cachedTarget: Logger | undefined;

    const resolveTarget = (): Logger => {
        const active = getActive();
        if (!childBindings) {
            return active;
        }
        if (active !== cachedActive || !cachedTarget) {
            cachedActive = active;
            cachedTarget = active.child(childBindings);
        }
        return cachedTarget;
    };

    const callLevel = (
        lvl: LogLevel,
        first: string | LogMeta | Error,
        second?: LogMeta | string,
    ): void => {
        const target = resolveTarget();
        if (first instanceof Error) {
            target[lvl](first, typeof second === "string" ? second : undefined);
        } else if (typeof first === "string") {
            target[lvl](first, second as LogMeta | undefined);
        } else {
            target[lvl](first, typeof second === "string" ? second : "");
        }
    };

    const proxy: Logger & { readonly [INTERNAL_REDACTOR]?: Redactor | undefined } = {
        get [INTERNAL_REDACTOR](): Redactor | undefined {
            return (getActive() as Logger & { readonly [INTERNAL_REDACTOR]?: Redactor | undefined })[INTERNAL_REDACTOR];
        },
        get level() {
            return resolveTarget().level;
        },
        get service() {
            return resolveTarget().service;
        },
        get module() {
            return resolveTarget().module;
        },
        get environment() {
            return resolveTarget().environment;
        },
        isLevelEnabled: (level) => resolveTarget().isLevelEnabled(level),
        setLevel: (level) => getActive().setLevel(level),
        setTransports: (transports) => getActive().setTransports(transports),
        silence: () => getActive().silence(),
        use: (interceptor) => getActive().use(interceptor),
        removeInterceptor: (target) => getActive().removeInterceptor(target),
        getInterceptors: () => getActive().getInterceptors(),
        trace(first: string | LogMeta | Error, second?: LogMeta | string) {
            callLevel("trace", first, second);
        },
        debug(first: string | LogMeta | Error, second?: LogMeta | string) {
            callLevel("debug", first, second);
        },
        info(first: string | LogMeta | Error, second?: LogMeta | string) {
            callLevel("info", first, second);
        },
        warn(first: string | LogMeta | Error, second?: LogMeta | string) {
            callLevel("warn", first, second);
        },
        error(first: string | LogMeta | Error, second?: LogMeta | string) {
            callLevel("error", first, second);
        },
        fatal(first: string | LogMeta | Error, second?: LogMeta | string) {
            callLevel("fatal", first, second);
        },
        child: (nextBindings) =>
            createGlobalLoggerProxy(
                getActive,
                childBindings ? { ...childBindings, ...nextBindings } : { ...nextBindings },
            ),
        flush: () => getActive().flush(),
        close: () => getActive().close(),
    };
    return proxy;
}
