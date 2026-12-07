// Entry point for the background worker process. Run with:  npm run worker
// It is a SEPARATE process from the web server (src/server.ts).
import { startClickWorker } from "./workers/click-worker.js";
import { pool } from "./db.js";
import { logger } from "./logger.js";
const log = logger.child({ component: "worker" });

const clickWorker = startClickWorker();
log.info("waiting for click jobs...");

async function shutdown(signal: string) {
  log.info({ signal }, "signal received, finishing running jobs");
  try {
    await clickWorker.close(); // lets active jobs finish, takes no new ones
    await pool.end();
  } catch (err) {
    log.error({ err }, "error during shutdown");
  }
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));