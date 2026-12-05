// Entry point for the background worker process. Run with:  npm run worker
// It is a SEPARATE process from the web server (src/server.ts).
import { startClickWorker } from "./workers/click-worker.js";
import { pool } from "./db.js";

const clickWorker = startClickWorker();
console.log("[worker] waiting for click jobs...");

async function shutdown(signal: string) {
  console.log(`[worker] ${signal} received, finishing running jobs`);
  try {
    await clickWorker.close(); // lets active jobs finish, takes no new ones
    await pool.end();
  } catch (err) {
    console.error("[worker] error during shutdown:", (err as Error).message);
  }
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));