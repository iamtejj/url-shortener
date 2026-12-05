// Demo: 3 good jobs and 1 "poison" job that always fails.
// Shows retries, the failed list (our dead-letter list) and job counts.
// Run with:  npm run queue-demo
import { clickQueue } from "./clicks.js";
import type { ClickJob } from "./click-job.js";
import { startClickWorker } from "../workers/click-worker.js";
import { queueConnection } from "./connection.js";
import { pool } from "../db.js";

const DEMO_CODE = "demo-click";
const clickWorker = startClickWorker(); // in a real app this is a separate process

const good: ClickJob = {
  code: DEMO_CODE,
  clickedAt: new Date().toISOString(),
  ip: "127.0.0.1",
  userAgent: "queue-demo",
  referer: null,
};
// code is null, but the database column is NOT NULL, so every attempt fails.
const poison = { ...good, code: null } as unknown as ClickJob;

// Quick retries so the demo takes seconds, not minutes.
const quick = { attempts: 3, backoff: { type: "fixed" as const, delay: 300 } };
await clickQueue.add("click", good);
await clickQueue.add("click", good);
await clickQueue.add("click", good);
await clickQueue.add("click", poison, quick);
console.log("added 3 good jobs and 1 poison job\n");

for (let i = 0; i < 8; i++) {
  await new Promise((r) => setTimeout(r, 500));
  const c = await clickQueue.getJobCounts("waiting", "active", "delayed", "completed", "failed");
  console.log(
    `waiting=${c.waiting} active=${c.active} delayed=${c.delayed} completed=${c.completed} failed=${c.failed}`,
  );
}

const failed = await clickQueue.getFailed();
console.log("\nfailed list (dead-letter):");
for (const job of failed) {
  console.log(`  job ${job.id}: ${job.attemptsMade} attempts, reason: ${job.failedReason}`);
}
const saved = await pool.query("SELECT count(*)::int AS n FROM clicks WHERE code = $1", [DEMO_CODE]);
console.log(`clicks saved in Postgres for '${DEMO_CODE}':`, saved.rows[0].n);

await pool.query("DELETE FROM clicks WHERE code = $1", [DEMO_CODE]); // clean up
await clickQueue.obliterate({ force: true });
await clickWorker.close();
await clickQueue.close();
queueConnection.disconnect();
await pool.end();