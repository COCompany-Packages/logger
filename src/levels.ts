import type { LogLevel, LogLevelWithSilent } from "./types.js";

export const LOG_LEVELS: readonly LogLevel[] = [
    "trace",
    "debug",
    "info",
    "warn",
    "error",
    "fatal",
] as const;

export const LEVEL_VALUES: Readonly<Record<LogLevelWithSilent, number>> = {
    trace: 10,
    debug: 20,
    info: 30,
    warn: 40,
    error: 50,
    fatal: 60,
    silent: Number.POSITIVE_INFINITY,
};

/**
 * Google Cloud Logging / OpenTelemetry compatible severity strings.
 */
export const LEVEL_SEVERITY: Readonly<Record<LogLevel, string>> = {
    trace: "DEBUG",
    debug: "DEBUG",
    info: "INFO",
    warn: "WARNING",
    error: "ERROR",
    fatal: "CRITICAL",
};

/**
 * OpenTelemetry severity numbers (RFC / OTel Logs Data Model).
 */
export const OTEL_SEVERITY_NUMBERS: Readonly<Record<LogLevel, number>> = {
    trace: 1,
    debug: 5,
    info: 9,
    warn: 13,
    error: 17,
    fatal: 21,
};

const LEVEL_ALIASES: Readonly<Record<string, LogLevelWithSilent>> = {
    trace: "trace",
    verbose: "trace",
    debug: "debug",
    info: "info",
    log: "info",
    warn: "warn",
    warning: "warn",
    error: "error",
    err: "error",
    fatal: "fatal",
    critical: "fatal",
    silent: "silent",
    none: "silent",
    off: "silent",
};

export function parseLogLevel(raw: string | undefined, fallback: LogLevelWithSilent): LogLevelWithSilent {
    if (!raw) {
        return fallback;
    }
    const normalized = raw.trim().toLowerCase();
    return Object.hasOwn(LEVEL_ALIASES, normalized) ? LEVEL_ALIASES[normalized]! : fallback;
}

export function isValidLogLevel(raw: string): raw is LogLevelWithSilent {
    return Object.hasOwn(LEVEL_ALIASES, raw.trim().toLowerCase());
}

export function shouldLog(messageLevel: LogLevel, minLevel: LogLevelWithSilent): boolean {
    if (minLevel === "silent") {
        return false;
    }
    return LEVEL_VALUES[messageLevel] >= LEVEL_VALUES[minLevel];
}
