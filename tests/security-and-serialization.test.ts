import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createLogger, MemoryTransport, safeJsonStringify } from "../dist/esm/index.js";

describe("Security Redaction & Safe Serialization", () => {
    it("redacts sensitive keys recursively across nested objects, arrays, Maps, and headers", () => {
        const memory = new MemoryTransport();
        const logger = createLogger({
            level: "info",
            format: "json",
            transports: [memory],
        });

        const secretMap = new Map<string, unknown>([
            ["apiKey", "sk-live-123456"],
            ["safeKey", "ok"],
        ]);

        logger.info("Auth payload", {
            password: "SuperSecretPassword!",
            authorization: "Bearer my.secret.jwt",
            headers: {
                cookie: "session=xyz",
                "x-internal-secret": "whsec_123",
                "x-custom-token": "tok_999",
                "content-type": "application/json",
            },
            nested: {
                streamKey: "live_secret_key",
                refreshToken: "rt_abcdef",
                smtp_pass: "mailpass",
                visible: "keep-me",
            },
            items: [{ clientSecret: "cs_123", name: "app" }],
            mapData: secretMap,
        });

        const line = memory.lines[0] ?? "";
        assert.doesNotMatch(line, /SuperSecretPassword/);
        assert.doesNotMatch(line, /my\.secret\.jwt/);
        assert.doesNotMatch(line, /session=xyz/);
        assert.doesNotMatch(line, /whsec_123/);
        assert.doesNotMatch(line, /tok_999/);
        assert.doesNotMatch(line, /live_secret_key/);
        assert.doesNotMatch(line, /rt_abcdef/);
        assert.doesNotMatch(line, /mailpass/);
        assert.doesNotMatch(line, /cs_123/);
        assert.doesNotMatch(line, /sk-live-123456/);

        const ctx = memory.records[0]?.context as Record<string, any>;
        assert.equal(ctx.password, "[REDACTED]");
        assert.equal(ctx.authorization, "[REDACTED]");
        assert.equal(ctx.headers.cookie, "[REDACTED]");
        assert.equal(ctx.headers["x-internal-secret"], "[REDACTED]");
        assert.equal(ctx.headers["x-custom-token"], "[REDACTED]");
        assert.equal(ctx.headers["content-type"], "application/json");
        assert.equal(ctx.nested.streamKey, "[REDACTED]");
        assert.equal(ctx.nested.refreshToken, "[REDACTED]");
        assert.equal(ctx.nested.visible, "keep-me");
        assert.equal(ctx.items[0].clientSecret, "[REDACTED]");
        assert.equal(ctx.items[0].name, "app");
        assert.equal(ctx.mapData.apiKey, "[REDACTED]");
        assert.equal(ctx.mapData.safeKey, "ok");
    });

    it("sanitizes inline secrets (Bearer, JWT, DB connection strings, sensitive query params) and prevents log forging", () => {
        const memory = new MemoryTransport();
        const logger = createLogger({
            level: "info",
            format: "json",
            redaction: { redactPiiEmails: true },
            transports: [memory],
        });

        const fakeJwt =
            "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U";

        logger.info(
            `Failed connect postgresql://admin:P@ssw0rd@db.local:5432/app header="Bearer abc123xyz" jwt=${fakeJwt} url=https://media.local/live/ch1?access_token=secret99&mode=hls\nFAKE LOG LINE\x1b[31mINJECTED\x1b[0m user=alice@example.com`,
        );

        const msg = memory.records[0]?.message ?? "";
        assert.ok(!msg.includes("P@ssw0rd"));
        assert.ok(!msg.includes("abc123xyz"));
        assert.ok(!msg.includes("dozjgNryP4J3"));
        assert.ok(!msg.includes("secret99"));
        assert.ok(msg.includes("mode=hls"));
        assert.ok(!msg.includes("\n"));
        assert.ok(!msg.includes("\x1b[31m"));
        assert.ok(msg.includes("al***@example.com"));
        assert.ok(!msg.includes("alice@example.com"));
    });

    it("safely serializes circular references, BigInt, Buffer, Set, Temporal, URL, and Error with cause chain", () => {
        const memory = new MemoryTransport();
        const logger = createLogger({
            level: "debug",
            environment: "development",
            format: "json",
            transports: [memory],
        });

        const circular: Record<string, unknown> = { label: "node" };
        circular.self = circular;

        const rootCause = new Error("ECONNREFUSED redis://user:topsecret@localhost:6379");
        const topErr = new Error("Cache write failed", { cause: rootCause }) as Error & {
            code?: string;
            statusCode?: number;
        };
        topErr.code = "CACHE_ERR";
        topErr.statusCode = 503;

        logger.error("Operation failed", {
            err: topErr,
            circular,
            big: 9007199254740993n,
            buf: Buffer.from("hello"),
            tags: new Set(["video", "drm"]),
            endpoint: new URL("https://stream.local/hls?token=secret123&quality=hd"),
        });

        const rec = memory.records[0];
        assert.ok(rec);
        assert.equal(rec.error?.name, "Error");
        assert.equal(rec.error?.code, "CACHE_ERR");
        assert.equal(rec.error?.statusCode, 503);
        assert.ok(rec.error?.stack?.includes("Cache write failed"));

        const cause = rec.error?.cause as { message?: string } | undefined;
        assert.ok(cause?.message?.includes("[REDACTED]"));
        assert.ok(!cause?.message?.includes("topsecret"));

        const ctx = rec.context as Record<string, any>;
        assert.equal(ctx.circular.self, "[Circular]");
        assert.equal(ctx.big, "9007199254740993n");
        assert.equal(ctx.buf, "[Buffer 5 bytes]");
        assert.deepEqual(ctx.tags, ["video", "drm"]);
        assert.ok(String(ctx.endpoint).includes("token=[REDACTED]"));
        assert.ok(String(ctx.endpoint).includes("quality=hd"));
    });

    it("supports allowKeys and customRedactor", () => {
        const memory = new MemoryTransport();
        const logger = createLogger({
            level: "info",
            format: "json",
            redaction: {
                allowKeys: ["token"],
                customRedactor: (key, value) =>
                    key === "documentId" && typeof value === "string"
                        ? `***${value.slice(-4)}`
                        : undefined,
            },
            transports: [memory],
        });

        logger.info("Custom redaction", {
            token: "public-id-allowed",
            documentId: "1234567890",
            password: "still-redacted",
        });

        const ctx = memory.records[0]?.context as Record<string, unknown>;
        assert.equal(ctx.token, "public-id-allowed");
        assert.equal(ctx.documentId, "***7890");
        assert.equal(ctx.password, "[REDACTED]");
    });

    it("handles shared non-circular refs, single-token URL creds, fragment preservation, and sanitized top-level context fields", () => {
        const shared = { ok: true };
        const serialized = safeJsonStringify({ a: shared, b: shared, big: 42n });
        assert.equal(serialized, '{"a":{"ok":true},"b":{"ok":true},"big":"42n"}');

        const memory = new MemoryTransport();
        const logger = createLogger({
            level: "info",
            format: "json",
            transports: [memory],
        });

        logger.info("Visit https://ghp_supersecret@github.com/org/repo?token=abc#readme", {
            correlationId: "corr-1\nINJECTED\x1b[31m",
            requestId: "req-1\r\nLINE",
        });

        const rec = memory.records[0];
        assert.ok(rec);
        assert.ok(!rec.message.includes("ghp_supersecret"));
        assert.ok(rec.message.includes("[REDACTED]@github.com"));
        assert.ok(rec.message.includes("token=[REDACTED]#readme"));
        assert.ok(!rec.correlationId?.includes("\n"));
        assert.ok(!rec.correlationId?.includes("\x1b[31m"));
        assert.ok(!rec.requestId?.includes("\n"));
    });
});
