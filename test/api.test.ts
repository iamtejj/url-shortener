// Integration tests: real Express app + real Postgres + real Redis (test copies).
import { describe, it, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { startTestServer, resetData, closeConnections } from "./helpers.js";
import { createLink } from "../src/services/links.js";
import { saveClick } from "../src/repositories/clicks.js";

let baseUrl = "";
let stopServer: () => Promise<void>;

before(async () => {
  const server = await startTestServer();
  baseUrl = server.baseUrl;
  stopServer = server.close;
});

beforeEach(async () => {
  await resetData(); // empty database + empty Redis before EVERY test
});

after(async () => {
  await stopServer();
  await closeConnections(); // otherwise the test process never exits
});

function postLink(body: unknown) {
  return fetch(`${baseUrl}/links`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("health", () => {
  it("GET /health returns ok", async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: "ok" });
  });
});

describe("POST /links", () => {
  it("creates a link and returns 201 with a short URL", async () => {
    const res = await postLink({ url: "https://example.com" });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { code: string; shortUrl: string; originalUrl: string };
    assert.equal(body.originalUrl, "https://example.com");
    assert.match(body.code, /^[A-Za-z0-9_-]{7}$/);
    assert.ok(body.shortUrl.endsWith(`/${body.code}`));
  });

  it("returns 400 VALIDATION_ERROR for a bad URL", async () => {
    const res = await postLink({ url: "javascript:alert(1)" });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: { code: string } };
    assert.equal(body.error.code, "VALIDATION_ERROR");
  });

  it("returns 400 INVALID_JSON for a broken body", async () => {
    const res = await fetch(`${baseUrl}/links`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not json",
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: { code: string } };
    assert.equal(body.error.code, "INVALID_JSON");
  });

  it("returns 429 with Retry-After after 10 creates in a minute", async () => {
    for (let i = 0; i < 10; i++) {
      assert.equal((await postLink({ url: "https://example.com" })).status, 201);
    }
    const res = await postLink({ url: "https://example.com" });
    assert.equal(res.status, 429);
    assert.ok(res.headers.get("retry-after"), "Retry-After header is missing");
  });
});

describe("GET /links/:code", () => {
  it("returns an existing link", async () => {
    const link = await createLink("https://example.com");
    const res = await fetch(`${baseUrl}/links/${link.code}`);
    assert.equal(res.status, 200);
    assert.equal(((await res.json()) as { originalUrl: string }).originalUrl, "https://example.com");
  });

  it("returns 404 for an unknown code", async () => {
    assert.equal((await fetch(`${baseUrl}/links/nope123`)).status, 404);
  });
});

describe("GET /:code (redirect)", () => {
  it("redirects with 302 to the original URL", async () => {
    const link = await createLink("https://example.com/page");
    const res = await fetch(`${baseUrl}/${link.code}`, { redirect: "manual" }); // do not follow it
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "https://example.com/page");
  });

  it("returns 404 for an unknown code", async () => {
    const res = await fetch(`${baseUrl}/nope123`, { redirect: "manual" });
    assert.equal(res.status, 404);
  });
});

describe("analytics", () => {
  async function seedClicks(code: string, referers: (string | null)[]) {
    for (const [i, referer] of referers.entries()) {
      await saveClick({
        code,
        clickedAt: new Date(Date.now() - i * 60_000), // one minute apart
        ip: "1.1.1.1",
        userAgent: "test",
        referer,
      });
    }
  }

  it("GET /stats counts total clicks and groups referrers", async () => {
    const link = await createLink("https://example.com");
    await seedClicks(link.code, ["https://google.com", "https://google.com", "https://google.com", "https://twitter.com", null]);

    const res = await fetch(`${baseUrl}/links/${link.code}/stats`);
    assert.equal(res.status, 200);
    const stats = (await res.json()) as {
      totalClicks: number;
      clicksPerDay: { day: string; clicks: number }[];
      topReferrers: { referrer: string; clicks: number }[];
    };
    assert.equal(stats.totalClicks, 5);
    assert.equal(stats.clicksPerDay.reduce((sum, d) => sum + d.clicks, 0), 5);
    assert.deepEqual(stats.topReferrers[0], { referrer: "https://google.com", clicks: 3 });
    assert.ok(stats.topReferrers.some((r) => r.referrer === "(direct)" && r.clicks === 1));
  });

  it("GET /stats returns 404 for an unknown link", async () => {
    assert.equal((await fetch(`${baseUrl}/links/nope123/stats`)).status, 404);
  });

  it("cursor pagination walks every click exactly once", async () => {
    const link = await createLink("https://example.com");
    await seedClicks(link.code, Array.from({ length: 25 }, () => null));

    const seen: number[] = [];
    const pageSizes: number[] = [];
    let cursor: string | null = null;
    do {
      const url: string = `${baseUrl}/links/${link.code}/clicks?limit=10` + (cursor ? `&cursor=${cursor}` : "");
      const page = (await (await fetch(url)).json()) as { items: { id: number }[]; nextCursor: string | null };
      pageSizes.push(page.items.length);
      seen.push(...page.items.map((i) => i.id));
      cursor = page.nextCursor;
    } while (cursor);

    assert.deepEqual(pageSizes, [10, 10, 5]);
    assert.equal(new Set(seen).size, 25); // no duplicates, nothing skipped
  });

  it("GET /clicks returns 400 INVALID_CURSOR for a bad cursor", async () => {
    const link = await createLink("https://example.com");
    const res = await fetch(`${baseUrl}/links/${link.code}/clicks?cursor=garbage`);
    assert.equal(res.status, 400);
    assert.equal(((await res.json()) as { error: { code: string } }).error.code, "INVALID_CURSOR");
  });
});


describe("health", () => {
  it("GET /health (liveness) returns ok", async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: "ok" });
  });

  it("GET /ready (readiness) checks Postgres and Redis", async () => {
    const res = await fetch(`${baseUrl}/ready`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: "ok", checks: { postgres: "ok", redis: "ok" } });
  });
});

describe("request id", () => {
  it("adds an X-Request-Id header to every response", async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.match(res.headers.get("x-request-id") ?? "", /^[0-9a-f-]{36}$/);
  });

  it("echoes a request id sent by the caller", async () => {
    const res = await fetch(`${baseUrl}/health`, { headers: { "x-request-id": "trace-me-42" } });
    assert.equal(res.headers.get("x-request-id"), "trace-me-42");
  });

  it("also adds it to error responses", async () => {
    const res = await fetch(`${baseUrl}/links/nope123`);
    assert.equal(res.status, 404);
    assert.ok(res.headers.get("x-request-id"));
  });
});