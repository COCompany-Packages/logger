import { OTEL_SEVERITY_NUMBERS } from "../levels.js";
import type {
    LogFormatter,
    Logger,
    LogLevel,
    LogLevelWithSilent,
    LogMeta,
    LogOutputFormat,
    LogRecord,
    LogTransport,
} from "../types.js";

/**
 * Structural OpenTelemetry Logs record compatible with `@opentelemetry/api-logs`.
 */
export interface OtelLogRecordLike {
    readonly timestamp?: number;
    readonly observedTimestamp?: number;
    readonly severityNumber?: number;
    readonly severityText?: string;
    readonly body?: unknown;
    readonly attributes?: Readonly<Record<string, unknown>>;
}

/**
 * Structural OpenTelemetry `Logger` contract requiring zero runtime `@opentelemetry/api-logs` dependency.
 */
export interface OtelLoggerLike {
    emit(logRecord: OtelLogRecordLike): void;
}

export interface OtelTransportOptions {
    readonly otelLogger: OtelLoggerLike;
    readonly name?: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    /** Optional static resource/instrumentation attributes attached to every emitted OTEL record. */
    readonly defaultAttributes?: Readonly<Record<string, unknown>>;
}

/**
 * `LogTransport` that emits sanitized `@co-company/logger` records to an OpenTelemetry Logs `Logger`.
 */
export class OtelTransport implements LogTransport {
    readonly name: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    private readonly otelLogger: OtelLoggerLike;
    private readonly defaultAttributes: Readonly<Record<string, unknown>>;

    constructor(options: OtelTransportOptions) {
        this.name = options.name ?? "otel";
        this.otelLogger = options.otelLogger;
        this.defaultAttributes = options.defaultAttributes ?? {};
        if (options.minLevel !== undefined) this.minLevel = options.minLevel;
        if (options.format !== undefined) this.format = options.format;
    }

    write(record: LogRecord): void {
        const attributes: Record<string, unknown> = {
            ...this.defaultAttributes,
            "deployment.environment": record.environment,
        };
        if (record.project !== undefined) attributes["co.project"] = record.project;
        if (record.service !== undefined) attributes["service.name"] = record.service;
        if (record.module !== undefined) attributes["code.namespace"] = record.module;
        if (record.version !== undefined) attributes["service.version"] = record.version;
        if (record.correlationId !== undefined) attributes["correlation.id"] = record.correlationId;
        if (record.requestId !== undefined) attributes["request.id"] = record.requestId;
        if (record.traceId !== undefined) attributes["trace_id"] = record.traceId;
        if (record.spanId !== undefined) attributes["span_id"] = record.spanId;
        if (record.tenantId !== undefined) attributes["tenant.id"] = record.tenantId;
        if (record.userId !== undefined) attributes["enduser.id"] = record.userId;

        if (record.context) {
            for (const [key, value] of Object.entries(record.context)) {
                attributes[key] = value;
            }
        }
        if (record.error) {
            attributes["exception.type"] = record.error.name;
            attributes["exception.message"] = record.error.message;
            if (record.error.stack !== undefined) {
                attributes["exception.stacktrace"] = record.error.stack;
            }
            if (record.error.code !== undefined) {
                attributes["exception.code"] = record.error.code;
            }
        }

        const epochMs = record.timestamp.epochMilliseconds;
        this.otelLogger.emit({
            timestamp: epochMs,
            observedTimestamp: epochMs,
            severityNumber: OTEL_SEVERITY_NUMBERS[record.level],
            severityText: record.severity,
            body: record.message,
            attributes,
        });
    }
}

export function createOtelTransport(options: OtelTransportOptions): OtelTransport {
    return new OtelTransport(options);
}

function mapOtelSeverityToCoLevel(severityNumber?: number, severityText?: string): LogLevel {
    if (typeof severityNumber === "number") {
        if (severityNumber <= 4) return "trace";
        if (severityNumber <= 8) return "debug";
        if (severityNumber <= 12) return "info";
        if (severityNumber <= 16) return "warn";
        if (severityNumber <= 20) return "error";
        return "fatal";
    }
    const text = (severityText ?? "").trim().toUpperCase();
    if (text.startsWith("TRACE")) return "trace";
    if (text.startsWith("DEBUG")) return "debug";
    if (text.startsWith("WARN")) return "warn";
    if (text.startsWith("FATAL") || text.startsWith("CRIT")) return "fatal";
    if (text.startsWith("ERR")) return "error";
    return "info";
}

/**
 * Wraps a `@co-company/logger` instance as an OpenTelemetry Logs `Logger` (`emit(...)`).
 */
export function asOtelLogger(target: Logger): OtelLoggerLike {
    return {
        emit(logRecord: OtelLogRecordLike): void {
            const level = mapOtelSeverityToCoLevel(logRecord.severityNumber, logRecord.severityText);
            const message =
                typeof logRecord.body === "string"
                    ? logRecord.body
                    : logRecord.body === undefined
                      ? ""
                      : String(logRecord.body);
            const meta: LogMeta | undefined = logRecord.attributes
                ? { ...logRecord.attributes }
                : undefined;
            if (meta && Object.keys(meta).length > 0) {
                target[level](message, meta);
            } else {
                target[level](message);
            }
        },
    };
}

export const createOtelBridge = asOtelLogger;
