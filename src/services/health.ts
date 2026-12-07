// Readiness: "can this instance do its job right now?" = are its dependencies reachable?
import { pool } from "../db.js";
import { redis } from "../redis.js";
import { runChecks } from "../readiness.js";
import type { ReadinessReport } from "../readiness.js";

export function checkReadiness(): Promise<ReadinessReport> {
  return runChecks({
    postgres: () => pool.query("SELECT 1"),
    redis: () => redis.ping(),
  });
}