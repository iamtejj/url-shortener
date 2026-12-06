// Shared helpers for the tests. Not a test file itself (the name has no ".test").
import type { AddressInfo } from "node:net";
import app from "../src/app.js";
import { pool } from "../src/db.js";
import { redis } from "../src/redis.js";
import { clickQueue } from "../src/queue/clicks.js";
import { queueConnection } from "../src/queue/connection.js";

// Safety net: these tests DELETE data. Refuse to run against anything that
// does not look like a test database.
export function assertTestEnvironment(): void {
  const url = process.env.DATABASE_URL ?? "";
  if (!url.includes("test")) {
    throw new Error(`Refusing to run tests: DATABASE_URL must contain "test" (got ${url})`);
  }
}

// Start the real Express app on a random free port (port 0 = "pick one for me").
export function startTestServer(): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise<void>((done) => {
            server.closeAllConnections(); // do not wait for idle keep-alive sockets
            server.close(() => done());
          }),
      });
    });
  });
}

// redis.connect() is not awaited in src/redis.ts, so wait until it is ready.
async function waitForRedis(): Promise<void> {
  for (let i = 0; i < 50 && !redis.isReady; i++) {
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!redis.isReady) throw new Error("Redis is not reachable for the tests");
}

// Every test starts from an empty database and an empty Redis.
export async function resetData(): Promise<void> {
  assertTestEnvironment();
  await waitForRedis();
  await pool.query("TRUNCATE clicks, links");
  await redis.flushDb();
}

export async function closeConnections(): Promise<void> {
  await pool.end();
  await redis.close();
  await clickQueue.close();
  queueConnection.disconnect();
}