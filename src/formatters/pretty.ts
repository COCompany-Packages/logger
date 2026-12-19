import { formatLocalDateTime } from "../time.js";
import type { ColorMode, LogFormatter, LogLevel, LogRecord, SerializedError } from "../types.js";

const ANSI = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    gray: "\x1b[90m",
    red: "\x1b[31m",
    brightRed: "\x1b[91m",
    bgRedWhite: "\x1b[41;97;1m",
    green: "\x1b[32m",
    yellow: "\x1b[33m",
    blue: "\x1b[34m",
    magenta: "\x1b[35m",
    cyan: "\x1b[36m",
    white: "\x1b[97m",
} as const;

interface LevelVisual {
    readonly label: string;
    readonly color: string;
}

const LEVEL_VISUALS: Readonly<Record<LogLevel, LevelVisual>> = {
    trace: { label: "TRACE", color: ANSI.gray },
    debug: { label: "DEBUG", color: ANSI.cyan },
    info: { label: "INFO ", color: ANSI.green },
    warn: { label: "WARN ", color: ANSI.yellow },
    error: { label: "ERROR", color: ANSI.brightRed },
    fatal: { label: "FATAL", color: ANSI.bgRedWhite },
};

export interface PrettyFormatterOptions {
    readonly colors?: ColorMode;
    readonly shortIds?: boolean;
    readonly showService?: boolean;
    readonly showTimestamp?: boolean;
}

export function resolveColorsEnabled(mode: ColorMode | undefined, env: NodeJS.ProcessEnv = process.env): boolean {
    if (typeof mode === "boolean") {
        return mode;
    }
    if (env.NO_COLOR !== undefined && env.NO_COLOR !== "") {
        return false;
    }
    if (env.NO_COLOR === "") {
        // Per no-color.org, even empty NO_COLOR in some tools or presence in Media Server disables colors.
        // Wait: Media Server uses `process.env.NO_COLOR === undefined`; respecting presence if defined.
        return false;
    }
    if (env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== "0" && env.FORCE_COLOR.toLowerCase() !== "false") {
        return true;
    }
    if (env.CI && env.CI !== "0" && env.CI.toLowerCase() !== "false") {
        return false;
    }
    return Boolean(process.stdout?.isTTY);
}

function shortId(value: string, enabled: boolean): string {
    if (!enabled) {
        return value;
    }
    return value.length > 10 ? value.slice(0, 8) : value;
}

function colorStatusCode(code: number, useColors: boolean): string {
    if (!useColors) {
        return String(code);
    }
    if (code >= 500) return `${ANSI.brightRed}${code}${ANSI.reset}`;
    if (code >= 400) return `${ANSI.yellow}${code}${ANSI.reset}`;
    if (code >= 300) return `${ANSI.cyan}${code}${ANSI.reset}`;
    return `${ANSI.green}${code}${ANSI.reset}`;
}

function formatScalar(value: unknown, useColors: boolean): string {
    if (typeof value === "string") {
        const rendered = /\s/.test(value) ? JSON.stringify(value) : value;
        return useColors ? `${ANSI.white}${rendered}${ANSI.reset}` : rendered;
    }
    if (typeof value === "number" || typeof value === "boolean") {
        const rendered = String(value);
        return useColors ? `${ANSI.cyan}${rendered}${ANSI.reset}` : rendered;
    }
    return String(value);
}

function renderErrorBlock(error: SerializedError, useColors: boolean, indent = "    "): string {
    const lines: string[] = [];
    const paint = (text: string) => (useColors ? `${ANSI.red}${text}${ANSI.reset}` : text);
    const paintDim = (text: string) => (useColors ? `${ANSI.dim}${text}${ANSI.reset}` : text);

    if (typeof error.stack === "string" && error.stack.trim().length > 0) {
        for (const stackLine of error.stack.split("\n")) {
            lines.push(`${indent}${paint(stackLine)}`);
        }
    } else {
        const metaParts: string[] = [];
        if (error.code !== undefined) metaParts.push(`code=${String(error.code)}`);
        if (error.statusCode !== undefined) metaParts.push(`statusCode=${String(error.statusCode)}`);
        const suffix = metaParts.length > 0 ? ` (${metaParts.join(", ")})` : "";
        lines.push(`${indent}${paint(`${error.name}: ${error.message}${suffix}`)}`);
    }

    if (error.details !== undefined) {
        const detailsJson = JSON.stringify(error.details, null, 2);
        lines.push(`${indent}${paintDim(`details: ${detailsJson}`)}`);
    }

    if (error.cause !== undefined) {
        if (typeof error.cause === "object" && error.cause !== null && "name" in error.cause && "message" in error.cause) {
            lines.push(`${indent}${paintDim("Caused by:")}`);
            lines.push(renderErrorBlock(error.cause as SerializedError, useColors, `${indent}  `));
        } else {
            lines.push(`${indent}${paintDim(`Caused by: ${JSON.stringify(error.cause)}`)}`);
        }
    }

    return lines.join("\n");
}

export function createPrettyFormatter(options: PrettyFormatterOptions = {}): LogFormatter {
    const useColors = resolveColorsEnabled(options.colors);
    const useShortIds = options.shortIds ?? true;
    const showService = options.showService ?? true;
    const showTimestamp = options.showTimestamp ?? true;

    return {
        format(record: LogRecord): string {
            const visual = LEVEL_VISUALS[record.level];
            const parts: string[] = [];

            if (showTimestamp && record.formattedTimestamp !== undefined) {
                const ts =
                    typeof record.formattedTimestamp === "number"
                        ? String(record.formattedTimestamp)
                        : record.formattedTimestamp;
                parts.push(useColors ? `${ANSI.gray}${ts}${ANSI.reset}` : ts);
            } else if (showTimestamp && record.formattedTimestamp === undefined) {
                const fallbackTs = formatLocalDateTime(record.timestamp);
                parts.push(useColors ? `${ANSI.gray}${fallbackTs}${ANSI.reset}` : fallbackTs);
            }

            const levelBadge = useColors
                ? `${visual.color}${ANSI.bold}${visual.label}${ANSI.reset}`
                : visual.label;
            parts.push(levelBadge);

            if (showService && (record.service || record.module)) {
                const scopeLabel = [record.service, record.module].filter(Boolean).join(":");
                parts.push(useColors ? `${ANSI.blue}[${scopeLabel}]${ANSI.reset}` : `[${scopeLabel}]`);
            }

            const ctxBadges: string[] = [];
            if (record.correlationId) {
                ctxBadges.push(`req:${shortId(record.correlationId, useShortIds)}`);
            } else if (record.requestId) {
                ctxBadges.push(`req:${shortId(record.requestId, useShortIds)}`);
            }
            if (record.traceId) {
                ctxBadges.push(`trace:${shortId(record.traceId, useShortIds)}`);
            }
            if (record.tenantId) {
                ctxBadges.push(`tenant:${shortId(record.tenantId, useShortIds)}`);
            }
            if (record.userId) {
                ctxBadges.push(`user:${shortId(record.userId, useShortIds)}`);
            }
            if (ctxBadges.length > 0) {
                const badgeText = `[${ctxBadges.join(" ")}]`;
                parts.push(useColors ? `${ANSI.magenta}${badgeText}${ANSI.reset}` : badgeText);
            }

            const messagePart = useColors ? `${ANSI.white}${record.message}${ANSI.reset}` : record.message;
            parts.push(messagePart);

            const inlineEntries: string[] = [];
            const nestedEntries: Array<[string, unknown]> = [];

            if (record.context) {
                for (const [key, value] of Object.entries(record.context)) {
                    if (value === undefined) {
                        continue;
                    }
                    if (value === null || typeof value !== "object") {
                        const k = useColors ? `${ANSI.gray}${key}=${ANSI.reset}` : `${key}=`;
                        const v =
                            key === "statusCode" && typeof value === "number"
                                ? colorStatusCode(value, useColors)
                                : formatScalar(value, useColors);
                        inlineEntries.push(`${k}${v}`);
                    } else {
                        nestedEntries.push([key, value]);
                    }
                }
            }

            let line = parts.join(" ");
            if (inlineEntries.length > 0) {
                const sep = useColors ? `${ANSI.gray}|${ANSI.reset}` : "|";
                line += ` ${sep} ${inlineEntries.join(" ")}`;
            }

            if (nestedEntries.length > 0) {
                const nestedLines = nestedEntries.map(([key, value]) => {
                    const rendered = JSON.stringify(value, null, 2)
                        .split("\n")
                        .map((l, idx) => (idx === 0 ? l : `    ${l}`))
                        .join("\n");
                    const k = useColors ? `${ANSI.cyan}${key}${ANSI.reset}` : key;
                    return `  ${k}: ${rendered}`;
                });
                line += `\n${nestedLines.join("\n")}`;
            }

            if (record.error) {
                line += `\n${renderErrorBlock(record.error, useColors)}`;
            }

            return line;
        },
    };
}
