// One shared logger for the whole app. Logs are JSON, one object per line,
// so tools (and "grep"/"jq") can search them by field.
import pino from "pino";

export const logger = pino({
  // LOG_LEVEL=debug shows more, LOG_LEVEL=silent turns logging off (used by tests).
  level: process.env.LOG_LEVEL ?? "info",
  // Never write secrets into logs.
  redact: ["req.headers.authorization", "req.headers.cookie"],
});