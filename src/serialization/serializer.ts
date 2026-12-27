import type { Redactor } from "../security/redactor.js";
import type { LogLevel, SerializationOptions, SerializedError } from "../types.js";

const DEFAULT_MAX_DEPTH = 6;
const DEFAULT_MAX_ARRAY_LENGTH = 50;
const DEFAULT_MAX_STRING_LENGTH = 4096;
const DEFAULT_MAX_ERROR_CAUSE_DEPTH = 4;

export interface ResolvedSerializationOptions {
    readonly maxDepth: number;
    readonly maxArrayLength: number;
    readonly maxStringLength: number;
    readonly includeStack: boolean | "errors-only";
    readonly maxErrorCauseDepth: number;
    readonly errorSerializer?: (error: Error) => SerializedError;
}

export function resolveSerializationOptions(
    options: SerializationOptions | undefined,
    defaultIncludeStack: boolean | "errors-only",
): ResolvedSerializationOptions {
    return {
        maxDepth: options?.maxDepth ?? DEFAULT_MAX_DEPTH,
        maxArrayLength: options?.maxArrayLength ?? DEFAULT_MAX_ARRAY_LENGTH,
        maxStringLength: options?.maxStringLength ?? DEFAULT_MAX_STRING_LENGTH,
        includeStack: options?.includeStack ?? defaultIncludeStack,
        maxErrorCauseDepth: options?.maxErrorCauseDepth ?? DEFAULT_MAX_ERROR_CAUSE_DEPTH,
        ...(options?.errorSerializer ? { errorSerializer: options.errorSerializer } : {}),
    };
}

function shouldIncludeStack(level: LogLevel, mode: boolean | "errors-only"): boolean {
    if (mode === true) {
        return true;
    }
    if (mode === false) {
        return false;
    }
    return level === "error" || level === "fatal";
}

function truncateString(value: string, maxLength: number): string {
    if (value.length <= maxLength) {
        return value;
    }
    return `${value.slice(0, maxLength)}...[truncated ${value.length - maxLength} chars]`;
}

export function serializeError(
    error: Error,
    redactor: Redactor,
    options: ResolvedSerializationOptions,
    level: LogLevel,
    causeDepth = 0,
    seen: WeakSet<object> = new WeakSet(),
): SerializedError {
    if (options.errorSerializer) {
        return options.errorSerializer(error);
    }

    if (seen.has(error)) {
        return { name: error.name || "Error", message: "[Circular Error]" };
    }
    seen.add(error);

    const record = error as unknown as Record<string, unknown>;
    const rawCode = record.code;
    const rawStatusCode = record.statusCode ?? record.status;
    const rawDetails = record.details;

    const includeStack = shouldIncludeStack(level, options.includeStack);
    const sanitizedMessage = truncateString(
        redactor.sanitizeString(error.message ?? ""),
        options.maxStringLength,
    );

    const serialized: {
        name: string;
        message: string;
        code?: string | number;
        statusCode?: number;
        stack?: string;
        cause?: SerializedError | unknown;
        errors?: readonly unknown[];
        details?: unknown;
    } = {
        name: error.name || "Error",
        message: sanitizedMessage,
    };

    if (typeof rawCode === "string" || typeof rawCode === "number") {
        serialized.code = rawCode;
    }

    if (typeof rawStatusCode === "number" && Number.isFinite(rawStatusCode)) {
        serialized.statusCode = rawStatusCode;
    }

    if (includeStack && typeof error.stack === "string" && error.stack.trim().length > 0) {
        serialized.stack = truncateString(
            redactor.sanitizeString(error.stack, { allowNewlines: true }),
            options.maxStringLength * 2,
        );
    }

    if ("cause" in error && error.cause !== undefined && causeDepth < options.maxErrorCauseDepth) {
        if (error.cause instanceof Error) {
            serialized.cause = serializeError(
                error.cause,
                redactor,
                options,
                level,
                causeDepth + 1,
                seen,
            );
        } else {
            serialized.cause = serializeValue(error.cause, redactor, options, level, 0, seen);
        }
    }

    if (error instanceof AggregateError && Array.isArray(error.errors)) {
        serialized.errors = error.errors
            .slice(0, options.maxArrayLength)
            .map((inner) =>
                inner instanceof Error
                    ? serializeError(inner, redactor, options, level, causeDepth + 1, seen)
                    : serializeValue(inner, redactor, options, level, 1, seen),
            );
    }

    if (rawDetails !== undefined) {
        serialized.details = serializeValue(rawDetails, redactor, options, level, 1, seen);
    }

    return serialized;
}

export function serializeValue(
    value: unknown,
    redactor: Redactor,
    options: ResolvedSerializationOptions,
    level: LogLevel,
    depth = 0,
    seen: WeakSet<object> = new WeakSet(),
): unknown {
    if (value === null || value === undefined) {
        return value;
    }

    const type = typeof value;
    if (type === "boolean") {
        return value;
    }
    if (type === "number") {
        return Number.isFinite(value) ? value : String(value);
    }
    if (type === "bigint") {
        return `${value.toString()}n`;
    }
    if (type === "string") {
        return truncateString(redactor.sanitizeString(value as string), options.maxStringLength);
    }
    if (type === "symbol") {
        return value.toString();
    }
    if (type === "function") {
        const fn = value as (...args: unknown[]) => unknown;
        return `[Function ${fn.name || "anonymous"}]`;
    }

    if (
        typeof Temporal !== "undefined" &&
        (value instanceof Temporal.Instant ||
            value instanceof Temporal.ZonedDateTime ||
            value instanceof Temporal.PlainDate ||
            value instanceof Temporal.PlainTime ||
            value instanceof Temporal.PlainDateTime ||
            value instanceof Temporal.Duration)
    ) {
        return value.toString();
    }
    if (Object.prototype.toString.call(value) === "[object Date]") {
        const jsonFn = (value as { toJSON?: () => unknown }).toJSON;
        const iso = typeof jsonFn === "function" ? jsonFn.call(value) : undefined;
        return typeof iso === "string" ? iso : String(value);
    }
    if (value instanceof URL) {
        return redactor.sanitizeUrl(value.toString());
    }
    if (value instanceof RegExp) {
        return value.toString();
    }
    if (typeof Buffer !== "undefined" && Buffer.isBuffer(value)) {
        return `[Buffer ${value.byteLength} bytes]`;
    }
    if (ArrayBuffer.isView(value)) {
        return `[${value.constructor.name} ${value.byteLength} bytes]`;
    }
    if (value instanceof Error) {
        return serializeError(value, redactor, options, level, 0, seen);
    }

    if (depth >= options.maxDepth) {
        return Array.isArray(value) ? `[Array(${value.length})]` : "[MaxDepth]";
    }

    if (typeof value === "object") {
        if (seen.has(value)) {
            return "[Circular]";
        }
        seen.add(value);

        try {
            if (Array.isArray(value)) {
                const limit = Math.min(value.length, options.maxArrayLength);
                const result: unknown[] = [];
                for (let i = 0; i < limit; i += 1) {
                    result.push(serializeValue(value[i], redactor, options, level, depth + 1, seen));
                }
                if (value.length > limit) {
                    result.push(`...[${value.length - limit} more items]`);
                }
                return result;
            }

            if (value instanceof Map) {
                const mapObj: Record<string, unknown> = {};
                let count = 0;
                for (const [k, v] of value.entries()) {
                    if (count >= options.maxArrayLength) {
                        mapObj.__truncated = `${value.size - count} more entries`;
                        break;
                    }
                    const keyStr = String(k);
                    const checked = redactor.redactKeyValue(keyStr, v);
                    mapObj[keyStr] = checked.redacted
                        ? checked.value
                        : serializeValue(v, redactor, options, level, depth + 1, seen);
                    count += 1;
                }
                return mapObj;
            }

            if (value instanceof Set) {
                const items: unknown[] = [];
                let count = 0;
                for (const entry of value.values()) {
                    if (count >= options.maxArrayLength) {
                        items.push(`...[${value.size - count} more items]`);
                        break;
                    }
                    items.push(serializeValue(entry, redactor, options, level, depth + 1, seen));
                    count += 1;
                }
                return items;
            }

            const obj: Record<string, unknown> = {};
            for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
                if (entry === undefined) {
                    continue;
                }
                const checked = redactor.redactKeyValue(key, entry);
                if (checked.redacted) {
                    obj[key] = checked.value;
                } else {
                    obj[key] = serializeValue(entry, redactor, options, level, depth + 1, seen);
                }
            }
            return obj;
        } finally {
            seen.delete(value);
        }
    }

    return String(value);
}

function toSafeJsonValue(value: unknown, seen: WeakSet<object>): unknown {
    if (value === null || value === undefined) {
        return value;
    }
    const type = typeof value;
    if (type === "bigint") {
        return `${value.toString()}n`;
    }
    if (type !== "object") {
        return value;
    }
    if (seen.has(value as object)) {
        return "[Circular]";
    }
    seen.add(value as object);
    try {
        if (Array.isArray(value)) {
            return value.map((item) => toSafeJsonValue(item, seen));
        }
        const toJson = (value as { toJSON?: () => unknown }).toJSON;
        if (typeof toJson === "function") {
            return toSafeJsonValue(toJson.call(value), seen);
        }
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            out[k] = toSafeJsonValue(v, seen);
        }
        return out;
    } finally {
        seen.delete(value as object);
    }
}

export function safeJsonStringify(value: unknown, space?: number): string {
    try {
        return space !== undefined ? JSON.stringify(value, null, space) : JSON.stringify(value);
    } catch {
        const safe = toSafeJsonValue(value, new WeakSet<object>());
        return space !== undefined ? JSON.stringify(safe, null, space) : JSON.stringify(safe);
    }
}
