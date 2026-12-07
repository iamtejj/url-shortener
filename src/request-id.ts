import { randomUUID } from "node:crypto";

// A request id lets you follow ONE request through all log lines.
// If the caller (a proxy, another service) already sent one, reuse it,
// but only if it looks safe: short, and only letters, digits, "-" and "_".
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function resolveRequestId(incoming: string | string[] | undefined): string {
  const value = Array.isArray(incoming) ? incoming[0] : incoming;
  return value !== undefined && SAFE_ID.test(value) ? value : randomUUID();
}