import { AsyncLocalStorage } from "node:async_hooks";
import type { ContextStoreReader, LogContext } from "../types.js";

/**
 * AsyncLocalStorage-backed execution context store for automatic propagation
 * of correlationId, requestId, traceId, spanId, tenantId, userId, and custom fields
 * across async boundaries (HTTP requests, workers, queue jobs, event handlers).
 */
export class LogContextStore implements ContextStoreReader {
    private readonly storage = new AsyncLocalStorage<Record<string, unknown>>();

    run<T>(context: LogContext, callback: () => T): T {
        const parent = this.storage.getStore();
        const merged: Record<string, unknown> = parent
            ? { ...parent, ...context }
            : { ...context };
        return this.storage.run(merged, callback);
    }

    get(): LogContext | undefined {
        const store = this.storage.getStore();
        return store ? ({ ...store } as LogContext) : undefined;
    }

    /**
     * Mutates the current active context store in-place (e.g. setting userId or
     * tenantId after authentication middleware runs).
     */
    set(patch: LogContext): boolean {
        const store = this.storage.getStore();
        if (!store) {
            return false;
        }
        for (const [key, value] of Object.entries(patch)) {
            if (value !== undefined) {
                store[key] = value;
            }
        }
        return true;
    }
}

export const defaultLogContext = new LogContextStore();

export function runWithLogContext<T>(context: LogContext, callback: () => T): T {
    return defaultLogContext.run(context, callback);
}

export function getLogContext(): LogContext | undefined {
    return defaultLogContext.get();
}

export function updateLogContext(patch: LogContext): boolean {
    return defaultLogContext.set(patch);
}
