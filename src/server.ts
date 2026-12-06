import app from "./app.js";
import { pool } from './db.js'
import { redis } from "./redis.js";
import { clickQueue } from "./queue/clicks.js";
import { queueConnection } from "./queue/connection.js";

const port = Number(process.env.PORT ?? 3000);

const server = app.listen(port, () => {
    console.log(`App is listening on port ${port}`);
})

function shutdown(signal: string) {
  console.log(`${signal} received, shutting down`);

  server.close(async (err) => {
    // runs when every connection has ended
    try {
      await pool.end();
    } catch (error) {
      console.error("Error occurred while closing database connection pool:", error);
    }
    try {
      await redis.close(); // finish pending commands, then close Redis
    } catch (error) {
      console.error("Error occurred while closing Redis:", (error as Error).message);
    }
    try {
      await clickQueue.close(); // stop the job producer
      queueConnection.disconnect();
    } catch (error) {
      console.error("Error occurred while closing the click queue:", (error as Error).message);
    }
    process.exit(err ? 1 : 0);
  });

  // safety net
  setTimeout(() => {
    console.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));