export type LogLevel = "trace" | "debug" | "info" | "warn" | "error" | "fatal";

export type LogLevelWithSilent = LogLevel | "silent";

export type LogEnvironment = "development" | "test" | "staging" | "production";

export type LogOutputFormat = "pretty" | "json";

export type JsonSchemaPreset = "standard" | "gcp" | "otel";

export type TimestampFormat = "iso" | "local" | "time" | "epoch" | "none" | ((instant: Temporal.Instant) => string);

export type ColorMode = boolean | "auto";

export type LogMeta = Record<string, unknown>;

export interface SerializedError {
    readonly name: string;
    readonly message: string;
    readonly code?: string | number;
    readonly statusCode?: number;
    readonly stack?: string;
    readonly cause?: SerializedError | unknown;
    readonly errors?: readonly unknown[];
    readonly details?: unknown;
}

export interface LogContext {
    readonly correlationId?: string;
    readonly requestId?: string;
    readonly traceId?: string;
    readonly spanId?: string;
    readonly tenantId?: string;
    readonly userId?: string;
    readonly sessionId?: string;
    readonly [key: string]: unknown;
}

export interface LogRecord {
    readonly timestamp: Temporal.Instant;
    readonly formattedTimestamp: string | number | undefined;
    readonly level: LogLevel;
    readonly levelValue: number;
    readonly severity: string;
    readonly message: string;
    readonly project?: string;
    readonly service?: string;
    readonly module?: string;
    readonly version?: string;
    readonly environment: LogEnvironment;
    readonly pid?: number;
    readonly hostname?: string;
    readonly correlationId?: string;
    readonly requestId?: string;
    readonly traceId?: string;
    readonly spanId?: string;
    readonly tenantId?: string;
    readonly userId?: string;
    readonly context?: LogMeta;
    readonly error?: SerializedError;
}

export interface LogFormatter {
    format(record: LogRecord): string;
}

export interface LogTransport {
    readonly name?: string;
    readonly minLevel?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    write(record: LogRecord, formatted: string): void;
    flush?(): Promise<void> | void;
    close?(): Promise<void> | void;
}

export type LogInterceptorMatcher =
    | readonly LogLevel[]
    | {
          readonly levels?: readonly LogLevel[] | undefined;
          readonly modules?: readonly string[] | undefined;
          readonly services?: readonly string[] | undefined;
      }
    | ((record: LogRecord) => boolean);

export type LogInterceptorDisposer = () => void;

export interface LogInterceptor {
    readonly name?: string | undefined;
    readonly match?: LogInterceptorMatcher | undefined;
    /**
     * Runs before a log record is formatted and dispatched to transports.
     * - Return a new `LogRecord` to enrich/transform it.
     * - Return `false` to drop/filter the record.
     * - Return `void` / `undefined` to keep it unchanged.
     */
    onLog(record: LogRecord): LogRecord | false | void;
}

export interface RedactionOptions {
    readonly enabled?: boolean;
    readonly replacement?: string;
    readonly keys?: readonly string[];
    readonly keyPatterns?: readonly RegExp[];
    readonly allowKeys?: readonly string[];
    readonly sanitizeStrings?: boolean;
    readonly redactUrls?: boolean;
    readonly redactPiiEmails?: boolean;
    readonly sanitizeControlChars?: boolean;
    readonly customRedactor?: (key: string, value: unknown) => unknown;
}

export interface SerializationOptions {
    readonly maxDepth?: number;
    readonly maxArrayLength?: number;
    readonly maxStringLength?: number;
    readonly includeStack?: boolean | "errors-only";
    readonly maxErrorCauseDepth?: number;
    readonly errorSerializer?: (error: Error) => SerializedError;
}

export interface ContextStoreReader {
    get(): LogContext | undefined;
}

export interface LoggerConfig {
    readonly level?: LogLevelWithSilent;
    readonly format?: LogOutputFormat | LogFormatter;
    readonly jsonPreset?: JsonSchemaPreset;
    readonly project?: string;
    readonly service?: string;
    readonly module?: string;
    readonly version?: string;
    readonly environment?: LogEnvironment;
    readonly defaultContext?: LogMeta;
    readonly colors?: ColorMode;
    readonly timestamp?: TimestampFormat;
    readonly includeHostMetadata?: boolean;
    readonly transports?: readonly LogTransport[];
    readonly interceptors?: readonly LogInterceptor[];
    readonly redaction?: RedactionOptions;
    readonly serialization?: SerializationOptions;
    readonly contextStore?: ContextStoreReader | false;
    readonly clock?: () => Temporal.Instant;
    readonly onTransportError?: (error: unknown, transportName: string) => void;
}

export interface Logger {
    readonly level: LogLevelWithSilent;
    readonly service: string | undefined;
    readonly module: string | undefined;
    readonly environment: LogEnvironment;

    isLevelEnabled(level: LogLevel): boolean;
    setLevel(level: LogLevelWithSilent): void;
    setTransports(transports: readonly LogTransport[]): void;
    silence(): void;
    use(interceptor: LogInterceptor): LogInterceptorDisposer;
    removeInterceptor(target: LogInterceptor | string): boolean;
    getInterceptors(): readonly LogInterceptor[];

    trace(message: string, context?: LogMeta): void;
    trace(context: LogMeta, message: string): void;
    trace(error: Error, message?: string): void;

    debug(message: string, context?: LogMeta): void;
    debug(context: LogMeta, message: string): void;
    debug(error: Error, message?: string): void;

    info(message: string, context?: LogMeta): void;
    info(context: LogMeta, message: string): void;
    info(error: Error, message?: string): void;

    warn(message: string, context?: LogMeta): void;
    warn(context: LogMeta, message: string): void;
    warn(error: Error, message?: string): void;

    error(message: string, context?: LogMeta): void;
    error(context: LogMeta, message: string): void;
    error(error: Error, message?: string): void;

    fatal(message: string, context?: LogMeta): void;
    fatal(context: LogMeta, message: string): void;
    fatal(error: Error, message?: string): void;

    child(bindings: LogMeta & { readonly module?: string; readonly service?: string }): Logger;
    flush(): Promise<void>;
    close(): Promise<void>;
}
