import type { TimestampFormat } from "./types.js";

function pad2(n: number): string {
    return String(n).padStart(2, "0");
}

function pad3(n: number): string {
    return String(n).padStart(3, "0");
}

export function formatIsoTimestamp(instant: Temporal.Instant): string {
    return instant.toString();
}

export function formatLocalDateTime(
    instant: Temporal.Instant,
    timeZone: string = Temporal.Now.timeZoneId(),
): string {
    const zdt = instant.toZonedDateTimeISO(timeZone);
    return `${zdt.year}-${pad2(zdt.month)}-${pad2(zdt.day)} ${pad2(zdt.hour)}:${pad2(zdt.minute)}:${pad2(zdt.second)}.${pad3(zdt.millisecond)}`;
}

export function formatLocalTimeOnly(
    instant: Temporal.Instant,
    timeZone: string = Temporal.Now.timeZoneId(),
): string {
    const zdt = instant.toZonedDateTimeISO(timeZone);
    return `${pad2(zdt.hour)}:${pad2(zdt.minute)}:${pad2(zdt.second)}.${pad3(zdt.millisecond)}`;
}

export function formatTimestamp(
    instant: Temporal.Instant,
    format: TimestampFormat,
): string | number | undefined {
    if (typeof format === "function") {
        return format(instant);
    }
    switch (format) {
        case "iso":
            return formatIsoTimestamp(instant);
        case "local":
            return formatLocalDateTime(instant);
        case "time":
            return formatLocalTimeOnly(instant);
        case "epoch":
            return instant.epochMilliseconds;
        case "none":
            return undefined;
    }
}

export function elapsedMsSince(start: Temporal.Instant): number {
    const diffNs = Temporal.Now.instant().epochNanoseconds - start.epochNanoseconds;
    return Math.round(Number(diffNs) / 10_000) / 100;
}
