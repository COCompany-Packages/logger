import type { LogMeta, LogRecord } from "../types.js";

export interface ExternalTransportMetadataOptions {
    /** Include record metadata (`service`, `module`, `correlationId`, `traceId`, `context`, `error`). Default: `true`. */
    readonly includeMetadata?: boolean;
    /** Include ISO timestamp string from `record.timestamp` inside metadata. Default: `false`. */
    readonly includeTimestamp?: boolean;
}

/**
 * Builds a clean, plain metadata object from a sanitized `LogRecord` for forwarding
 * to external loggers (Pino, Winston, OpenTelemetry, Consola, Bunyan, Log4js).
 */
export function buildExternalPayload(
    record: LogRecord,
    options: ExternalTransportMetadataOptions = {},
): LogMeta {
    if (options.includeMetadata === false) {
        return {};
    }

    const payload: LogMeta = {};
    if (options.includeTimestamp) {
        payload["timestamp"] = record.timestamp.toString();
    }
    if (record.project !== undefined) payload["project"] = record.project;
    if (record.service !== undefined) payload["service"] = record.service;
    if (record.module !== undefined) payload["module"] = record.module;
    if (record.version !== undefined) payload["version"] = record.version;
    payload["environment"] = record.environment;
    if (record.correlationId !== undefined) payload["correlationId"] = record.correlationId;
    if (record.requestId !== undefined) payload["requestId"] = record.requestId;
    if (record.traceId !== undefined) payload["traceId"] = record.traceId;
    if (record.spanId !== undefined) payload["spanId"] = record.spanId;
    if (record.tenantId !== undefined) payload["tenantId"] = record.tenantId;
    if (record.userId !== undefined) payload["userId"] = record.userId;
    if (record.context !== undefined) {
        for (const [key, value] of Object.entries(record.context)) {
            if (!(key in payload)) {
                payload[key] = value;
            }
        }
    }
    if (record.error !== undefined) {
        payload["err"] = record.error;
    }
    return payload;
}

/**
 * Normalizes flexible `(objOrErrOrMsg, msg?)` arguments into `[message, meta]`.
 */
export function normalizeExternalLogArgs(
    first: unknown,
    second?: unknown,
): { readonly message: string; readonly meta?: LogMeta; readonly error?: Error } {
    if (first instanceof Error) {
        const message = typeof second === "string" ? second : first.message;
        return { message, error: first };
    }
    if (typeof first === "string") {
        if (second && typeof second === "object" && !Array.isArray(second)) {
            return { message: first, meta: second as LogMeta };
        }
        return { message: first };
    }
    if (first && typeof first === "object" && !Array.isArray(first)) {
        const meta = first as LogMeta;
        const message =
            typeof second === "string"
                ? second
                : typeof meta["msg"] === "string"
                  ? meta["msg"]
                  : typeof meta["message"] === "string"
                    ? meta["message"]
                    : "";
        return { message, meta };
    }
    return { message: String(first ?? "") };
}
