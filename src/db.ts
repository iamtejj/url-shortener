import pg from "pg";
import { logger } from "./logger.js";
const log = logger.child({ component: "db" });

const { DATABASE_URL } = process.env;

// Fail fast: without this, pg silently falls back to default settings
// and may connect to the wrong database.
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
}

export const pool = new pg.Pool({
  connectionString: DATABASE_URL,
});

pool.on("error", (err) => log.error({ err }, "unexpected error on an idle database client"));