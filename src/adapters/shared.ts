import { INTERNAL_REDACTOR } from "../core/co-logger.js";
import { createRedactor, type Redactor } from "../security/redactor.js";
import type { Logger } from "../types.js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_CORRELATION_ID_REGEX = /^[A-Za-z0-9._:/-]{1,128}$/;

export function sanitizeCorrelationId(
    raw: string | undefined,
    options?: { readonly validateUuid?: boolean },
): string | undefined {
    if (!raw) {
        return undefined;
    }
    const trimmed = raw.trim();
    if (!trimmed) {
        return undefined;
    }
    if (options?.validateUuid) {
        return UUID_REGEX.test(trimmed) ? trimmed : undefined;
    }
    return SAFE_CORRELATION_ID_REGEX.test(trimmed) ? trimmed : undefined;
}

export function resolveAdapterRedactor(
    targetLogger: Logger,
    sanitizeQuery = true,
): Redactor {
    if (!sanitizeQuery) {
        return createRedactor({ redactUrls: false });
    }
    const attached = (targetLogger as Logger & { readonly [INTERNAL_REDACTOR]?: Redactor })[
        INTERNAL_REDACTOR
    ];
    return attached ?? createRedactor({ redactUrls: true });
}

export interface ResponseWithLifecycle {
    readonly writableEnded?: boolean;
    on?(event: "finish" | "close", listener: () => void): unknown;
}

export function attachFinishOrCloseListener(
    res: ResponseWithLifecycle,
    onDone: () => void,
): void {
    if (typeof res.on !== "function") {
        return;
    }
    let logged = false;
    const handle = (): void => {
        if (logged) {
            return;
        }
        logged = true;
        onDone();
    };
    res.on("finish", handle);
    res.on("close", () => {
        if (res.writableEnded !== true) {
            handle();
        }
    });
}
