import { parseLogLevel } from "../levels.js";
import type {
    ColorMode,
    JsonSchemaPreset,
    LogEnvironment,
    LoggerConfig,
    LogLevelWithSilent,
    LogOutputFormat,
    TimestampFormat,
} from "../types.js";

export interface EnvironmentDefaults {
    readonly level: LogLevelWithSilent;
    readonly format: LogOutputFormat;
    readonly colors: ColorMode;
    readonly timestamp: TimestampFormat;
    readonly includeHostMetadata: boolean;
    readonly includeStack: boolean | "errors-only";
}

export const ENVIRONMENT_PRESETS: Readonly<Record<LogEnvironment, EnvironmentDefaults>> = {
    development: {
        level: "debug",
        format: "pretty",
        colors: "auto",
        timestamp: "local",
        includeHostMetadata: false,
        includeStack: true,
    },
    test: {
        level: "silent",
        format: "json",
        colors: false,
        timestamp: "iso",
        includeHostMetadata: false,
        includeStack: true,
    },
    staging: {
        level: "info",
        format: "json",
        colors: false,
        timestamp: "iso",
        includeHostMetadata: true,
        includeStack: "errors-only",
    },
    production: {
        level: "info",
        format: "json",
        colors: false,
        timestamp: "iso",
        includeHostMetadata: true,
        includeStack: "errors-only",
    },
};

export function resolveEnvironment(
    env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {},
): LogEnvironment {
    if (env.VITEST === "true" || env.JEST_WORKER_ID !== undefined) {
        return "test";
    }
    const raw = env.NODE_ENV?.trim().toLowerCase();
    switch (raw) {
        case "production":
        case "prod":
            return "production";
        case "staging":
        case "stage":
            return "staging";
        case "test":
        case "testing":
            return "test";
        default:
            return "development";
    }
}

function parseOptionalFormat(raw: string | undefined): LogOutputFormat | undefined {
    const value = raw?.trim().toLowerCase();
    if (value === "pretty" || value === "json") {
        return value;
    }
    return undefined;
}

function parseOptionalJsonPreset(raw: string | undefined): JsonSchemaPreset | undefined {
    const value = raw?.trim().toLowerCase();
    if (value === "standard" || value === "gcp" || value === "otel") {
        return value;
    }
    return undefined;
}

function parseOptionalColorMode(env: Record<string, string | undefined>): ColorMode | undefined {
    if (env.NO_COLOR !== undefined && env.NO_COLOR !== "") {
        return false;
    }
    const raw = env.LOG_COLORS?.trim().toLowerCase();
    if (raw === "true" || raw === "1" || raw === "yes") {
        return true;
    }
    if (raw === "false" || raw === "0" || raw === "no") {
        return false;
    }
    if (raw === "auto") {
        return "auto";
    }
    return undefined;
}

function parseOptionalTimestamp(raw: string | undefined): TimestampFormat | undefined {
    const value = raw?.trim().toLowerCase();
    if (value === "iso" || value === "local" || value === "time" || value === "epoch" || value === "none") {
        return value;
    }
    return undefined;
}

/**
 * Resolves a LoggerConfig from environment variables while allowing explicit
 * overrides from code to take precedence.
 */
export function resolveConfigFromEnv(
    overrides: LoggerConfig = {},
    env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {},
): LoggerConfig {
    const environment = overrides.environment ?? resolveEnvironment(env);
    const preset = ENVIRONMENT_PRESETS[environment];

    const envLevel = env.LOG_LEVEL ? parseLogLevel(env.LOG_LEVEL, preset.level) : undefined;
    const envFormat = parseOptionalFormat(env.LOG_FORMAT);
    const envJsonPreset = parseOptionalJsonPreset(env.LOG_JSON_PRESET);
    const envColors = parseOptionalColorMode(env);
    const envTimestamp = parseOptionalTimestamp(env.LOG_TIMESTAMP_FORMAT);
    const envService = env.LOG_SERVICE?.trim() || undefined;
    const envProject = env.LOG_PROJECT?.trim() || undefined;

    const resolvedFormat = overrides.format ?? envFormat ?? preset.format;
    const defaultTimestamp: TimestampFormat =
        resolvedFormat === "json" ? "iso" : preset.timestamp;

    const result: LoggerConfig = {
        ...overrides,
        environment,
        level: overrides.level ?? envLevel ?? preset.level,
        format: resolvedFormat,
        colors: overrides.colors ?? envColors ?? preset.colors,
        timestamp: overrides.timestamp ?? envTimestamp ?? defaultTimestamp,
        includeHostMetadata: overrides.includeHostMetadata ?? preset.includeHostMetadata,
        ...(overrides.jsonPreset !== undefined
            ? { jsonPreset: overrides.jsonPreset }
            : envJsonPreset !== undefined
              ? { jsonPreset: envJsonPreset }
              : {}),
        ...(overrides.service !== undefined
            ? { service: overrides.service }
            : envService !== undefined
              ? { service: envService }
              : {}),
        ...(overrides.project !== undefined
            ? { project: overrides.project }
            : envProject !== undefined
              ? { project: envProject }
              : {}),
    };

    return result;
}
