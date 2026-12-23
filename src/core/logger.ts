import os from "node:os";
import { ENVIRONMENT_PRESETS, resolveConfigFromEnv } from "../config/env.js";
import { defaultLogContext } from "../context/store.js";
import { createJsonFormatter } from "../formatters/json.js";
import { createPrettyFormatter } from "../formatters/pretty.js";
import { createRedactor } from "../security/redactor.js";
import { resolveSerializationOptions } from "../serialization/serializer.js";
import { ConsoleTransport } from "../transports/console.js";
import type {
    LogFormatter,
    Logger,
    LoggerConfig,
    LogTransport,
} from "../types.js";
import { CoLogger, type SharedRuntime } from "./co-logger.js";

export { CoLogger };

export function createLogger(config: LoggerConfig = {}): Logger {
    const resolved = resolveConfigFromEnv(config);
    const environment = resolved.environment ?? "development";
    const envPreset = ENVIRONMENT_PRESETS[environment];

    const jsonPreset = resolved.jsonPreset ?? "standard";
    const prettyFormatter = createPrettyFormatter({
        ...(resolved.colors !== undefined ? { colors: resolved.colors } : {}),
    });
    const jsonFormatter = createJsonFormatter({ preset: jsonPreset });

    let defaultFormatter: LogFormatter;
    if (resolved.format && typeof resolved.format === "object") {
        defaultFormatter = resolved.format;
    } else if (resolved.format === "pretty") {
        defaultFormatter = prettyFormatter;
    } else {
        defaultFormatter = jsonFormatter;
    }

    const transports: readonly LogTransport[] =
        resolved.transports && resolved.transports.length > 0
            ? resolved.transports
            : [new ConsoleTransport()];

    const contextStore =
        resolved.contextStore === false ? undefined : (resolved.contextStore ?? defaultLogContext);

    const runtime: SharedRuntime = {
        project: resolved.project,
        version: resolved.version,
        environment,
        includeHostMetadata: resolved.includeHostMetadata ?? envPreset.includeHostMetadata,
        pid: process.pid,
        hostname: os.hostname(),
        timestamp: resolved.timestamp ?? envPreset.timestamp,
        jsonPreset,
        defaultFormatter,
        prettyFormatter,
        jsonFormatter,
        redactor: createRedactor(resolved.redaction),
        serialization: resolveSerializationOptions(resolved.serialization, envPreset.includeStack),
        transports,
        contextStore,
        clock: resolved.clock ?? (() => Temporal.Now.instant()),
        onTransportError:
            resolved.onTransportError ??
            ((err, name) => {
                process.stderr.write(
                    `[@co-company/logger] Transport "${name}" failed: ${err instanceof Error ? err.message : String(err)}\n`,
                );
            }),
        level: resolved.level ?? envPreset.level,
    };

    return new CoLogger(runtime, {
        service: resolved.service,
        module: resolved.module,
        bindings: resolved.defaultContext,
    });
}

let defaultLoggerInstance: Logger | null = null;

/**
 * Returns the process-wide default Node.js logger (lazily initialized).
 */
export function getDefaultLogger(): Logger {
    if (!defaultLoggerInstance) {
        defaultLoggerInstance = createLogger();
    }
    return defaultLoggerInstance;
}

/**
 * Replaces or reconfigures the process-wide default logger (level, transports, service, etc.).
 */
export function configureDefaultLogger(config: LoggerConfig | Logger): Logger {
    defaultLoggerInstance =
        typeof (config as Logger).info === "function"
            ? (config as Logger)
            : createLogger(config as LoggerConfig);
    return defaultLoggerInstance;
}

/**
 * Silences the process-wide default logger immediately.
 */
export function silenceDefaultLogger(): void {
    getDefaultLogger().silence();
}
