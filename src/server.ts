import app from "./app.js";
import { pool } from './db.js'
import { redis } from "./redis.js";
import { clickQueue } from "./queue/clicks.js";
import { queueConnection } from "./queue/connection.js";
import { logger } from "./logger.js";

const log = logger.child({ component: "server" });

const port = Number(process.env.PORT ?? 3000);

const server = app.listen(port, () => {
    log.info({ port }, "app listening");
})

function shutdown(signal: string) {
  log.info({ signal }, "signal received, shutting down");

  server.close(async (err) => {
    // runs when every connection has ended
    try {
      await pool.end();
    } catch (error) {
      log.error({ err: error }, "error while closing database pool");
    }
    try {
      await redis.close(); // finish pending commands, then close Redis
    } catch (error) {
      log.error({ err: error }, "error while closing Redis");
    }
    try {
      await clickQueue.close(); // stop the job producer
      queueConnection.disconnect();
    } catch (error) {
      log.error({ err: error }, "error while closing the click queue");

    }
    process.exit(err ? 1 : 0);
  });

  // safety net
  setTimeout(() => {
    log.error("forced shutdown after timeout");
    process.exit(1);
  }, 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));