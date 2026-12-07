import { Redis } from "ioredis";
import { logger } from "../logger.js";
const log = logger.child({ component: "queue-connection" });
const { REDIS_URL } = process.env;

if (!REDIS_URL) {
  throw new Error("REDIS_URL is not set. Copy .env.example to .env and fill it in.");
}

// Used by the web server to ADD jobs. With the offline queue off, a call fails
// immediately when Redis is down, instead of hanging the redirect.
export const queueConnection = new Redis(REDIS_URL, { enableOfflineQueue: false });
queueConnection.on("error", (err) => log.error({ err }, "queue connection error"));

// Used by a worker to WAIT for jobs. BullMQ requires maxRetriesPerRequest: null
// for this kind of long-waiting connection.
export function createWorkerConnection(): Redis {
  const connection = new Redis(REDIS_URL!, { maxRetriesPerRequest: null });
  connection.on("error", (err) => log.error({ err }, "worker connection error"));
  return connection;
}