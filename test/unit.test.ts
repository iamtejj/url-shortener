// Unit tests: small pieces of logic, no HTTP, no database queries.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { encodeCursor, decodeCursor } from "../src/cursor.js";
import { createLinkSchema, cursorQuerySchema } from "../src/schemas.js";
import { AppError } from "../src/errors.js";
import { resolveRequestId } from "../src/request-id.js";
import { runChecks } from "../src/readiness.js";

const row = { id: 42, clickedAt: new Date("2026-12-05T10:00:00.123Z") };

describe("cursor encode/decode", () => {
  it("round-trips: decode(encode(row)) gives back the same position", () => {
    const decoded = decodeCursor(encodeCursor(row));
    assert.equal(decoded.id, 42);
    assert.equal(decoded.clickedAt.toISOString(), "2026-12-05T10:00:00.123Z");
  });

  it("rejects text that is not a cursor", () => {
    assert.throws(
      () => decodeCursor("garbage"),
      (err) => err instanceof AppError && err.code === "INVALID_CURSOR" && err.statusCode === 400,
    );
  });

  it("rejects a cursor with a non-numeric id", () => {
    const bad = Buffer.from("2026-12-05T10:00:00.000Z|abc").toString("base64url");
    assert.throws(() => decodeCursor(bad), AppError);
  });
});

describe("createLinkSchema", () => {
  it("accepts http and https URLs", () => {
    assert.equal(createLinkSchema.safeParse({ url: "https://example.com" }).success, true);
    assert.equal(createLinkSchema.safeParse({ url: "http://example.com/a?b=1" }).success, true);
  });

  it("rejects other protocols, bad URLs and a missing url", () => {
    assert.equal(createLinkSchema.safeParse({ url: "javascript:alert(1)" }).success, false);
    assert.equal(createLinkSchema.safeParse({ url: "ftp://example.com" }).success, false);
    assert.equal(createLinkSchema.safeParse({ url: "not a url" }).success, false);
    assert.equal(createLinkSchema.safeParse({}).success, false);
  });
});

describe("cursorQuerySchema", () => {
  it("uses limit 20 when none is given", () => {
    assert.equal(cursorQuerySchema.parse({}).limit, 20);
  });

  it("turns the query-string text '5' into the number 5", () => {
    assert.equal(cursorQuerySchema.parse({ limit: "5" }).limit, 5);
  });

  it("rejects limits outside 1..100", () => {
    assert.equal(cursorQuerySchema.safeParse({ limit: "0" }).success, false);
    assert.equal(cursorQuerySchema.safeParse({ limit: "101" }).success, false);
  });
});

describe("resolveRequestId", () => {
  it("reuses a safe id sent by the caller", () => {
    assert.equal(resolveRequestId("abc-123_X"), "abc-123_X");
  });

  it("generates a new id when none is sent", () => {
    assert.match(resolveRequestId(undefined), /^[0-9a-f-]{36}$/);
  });

  it("does not trust ids that are unsafe or too long", () => {
    const unsafe = resolveRequestId("bad id\nwith newline");
    assert.notEqual(unsafe, "bad id\nwith newline");
    assert.match(unsafe, /^[0-9a-f-]{36}$/);
    assert.match(resolveRequestId("x".repeat(65)), /^[0-9a-f-]{36}$/);
  });
});

describe("runChecks (readiness)", () => {
  it("reports ok when every check passes", async () => {
    const report = await runChecks({ a: async () => 1, b: async () => 2 });
    assert.deepEqual(report, { status: "ok", checks: { a: "ok", b: "ok" } });
  });

  it("reports unavailable and names the failing check", async () => {
    const report = await runChecks({
      a: async () => 1,
      b: async () => {
        throw new Error("connection refused");
      },
    });
    assert.equal(report.status, "unavailable");
    assert.deepEqual(report.checks, { a: "ok", b: "down" });
  });

  it("treats a check that hangs as down once the timeout passes", async () => {
    const hang = () => new Promise<never>(() => {}); // never finishes
    const started = Date.now();
    const report = await runChecks({ slow: hang }, 50);
    assert.equal(report.checks.slow, "down");
    assert.ok(Date.now() - started < 1000, "should give up quickly, not wait forever");
  });
});