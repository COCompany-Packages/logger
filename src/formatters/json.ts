import { OTEL_SEVERITY_NUMBERS } from "../levels.js";
import { safeJsonStringify } from "../serialization/serializer.js";
import type { JsonSchemaPreset, LogFormatter, LogRecord } from "../types.js";

export interface JsonFormatterOptions {
    readonly preset?: JsonSchemaPreset;
    readonly space?: number;
}

function buildStandardPayload(record: LogRecord): Record<string, unknown> {
    const payload: Record<string, unknown> = {};

    if (record.formattedTimestamp !== undefined) {
        payload.timestamp = record.formattedTimestamp;
    }
    payload.level = record.level;
    payload.levelValue = record.levelValue;
    payload.message = record.message;

    if (record.project !== undefined) payload.project = record.project;
    if (record.service !== undefined) payload.service = record.service;
    if (record.module !== undefined) payload.module = record.module;
    if (record.version !== undefined) payload.version = record.version;
    payload.environment = record.environment;

    if (record.pid !== undefined) payload.pid = record.pid;
    if (record.hostname !== undefined) payload.hostname = record.hostname;

    if (record.correlationId !== undefined) payload.correlationId = record.correlationId;
    if (record.requestId !== undefined) payload.requestId = record.requestId;
    if (record.traceId !== undefined) payload.traceId = record.traceId;
    if (record.spanId !== undefined) payload.spanId = record.spanId;
    if (record.tenantId !== undefined) payload.tenantId = record.tenantId;
    if (record.userId !== undefined) payload.userId = record.userId;

    if (record.context !== undefined && Object.keys(record.context).length > 0) {
        payload.context = record.context;
    }
    if (record.error !== undefined) {
        payload.error = record.error;
    }

    return payload;
}

function buildGcpPayload(record: LogRecord): Record<string, unknown> {
    const payload: Record<string, unknown> = {
        severity: record.severity,
        message: record.message,
        time: record.formattedTimestamp ?? record.timestamp.toString(),
        level: record.level,
        environment: record.environment,
    };

    if (record.project !== undefined) payload.project = record.project;
    if (record.service !== undefined) payload.service = record.service;
    if (record.module !== undefined) payload.module = record.module;
    if (record.version !== undefined) payload.version = record.version;
    if (record.correlationId !== undefined) payload.correlationId = record.correlationId;
    if (record.tenantId !== undefined) payload.tenantId = record.tenantId;
    if (record.userId !== undefined) payload.userId = record.userId;
    if (record.traceId !== undefined) payload["logging.googleapis.com/trace"] = record.traceId;
    if (record.spanId !== undefined) payload["logging.googleapis.com/spanId"] = record.spanId;
    if (record.context !== undefined && Object.keys(record.context).length > 0) {
        payload.context = record.context;
    }
    if (record.error !== undefined) {
        payload.error = record.error;
        if (record.error.stack) {
            payload.stack_trace = record.error.stack;
        }
    }

    return payload;
}

function buildOtelPayload(record: LogRecord): Record<string, unknown> {
    const resource: Record<string, unknown> = {
        "deployment.environment": record.environment,
    };
    if (record.service !== undefined) resource["service.name"] = record.service;
    if (record.version !== undefined) resource["service.version"] = record.version;
    if (record.project !== undefined) resource["service.namespace"] = record.project;
    if (record.hostname !== undefined) resource["host.name"] = record.hostname;
    if (record.pid !== undefined) resource["process.pid"] = record.pid;

    const attributes: Record<string, unknown> = {
        ...(record.context ?? {}),
    };
    if (record.module !== undefined) attributes["code.module"] = record.module;
    if (record.correlationId !== undefined) attributes["correlation.id"] = record.correlationId;
    if (record.requestId !== undefined) attributes["request.id"] = record.requestId;
    if (record.tenantId !== undefined) attributes["tenant.id"] = record.tenantId;
    if (record.userId !== undefined) attributes["enduser.id"] = record.userId;
    if (record.error !== undefined) {
        attributes["exception.type"] = record.error.name;
        attributes["exception.message"] = record.error.message;
        if (record.error.stack) {
            attributes["exception.stacktrace"] = record.error.stack;
        }
    }

    const payload: Record<string, unknown> = {
        Timestamp: Number(record.timestamp.epochNanoseconds),
        ObservedTimestamp: record.formattedTimestamp ?? record.timestamp.toString(),
        SeverityText: record.level.toUpperCase(),
        SeverityNumber: OTEL_SEVERITY_NUMBERS[record.level],
        Body: record.message,
        Resource: resource,
        Attributes: attributes,
    };
    if (record.traceId !== undefined) payload.TraceId = record.traceId;
    if (record.spanId !== undefined) payload.SpanId = record.spanId;

    return payload;
}

export function createJsonFormatter(options: JsonFormatterOptions = {}): LogFormatter {
    const preset = options.preset ?? "standard";
    const space = options.space;

    return {
        format(record: LogRecord): string {
            let payload: Record<string, unknown>;
            switch (preset) {
                case "gcp":
                    payload = buildGcpPayload(record);
                    break;
                case "otel":
                    payload = buildOtelPayload(record);
                    break;
                case "standard":
                default:
                    payload = buildStandardPayload(record);
                    break;
            }
            if (space !== undefined) {
                return JSON.stringify(payload, null, space);
            }
            return safeJsonStringify(payload);
        },
    };
}
