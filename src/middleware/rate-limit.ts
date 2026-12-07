import type { RequestHandler } from "express";
import { redis } from "../redis.js";
import { TooManyRequestsError } from "../errors.js";
import { logger } from "../logger.js";
const log = logger.child({ component: "rate-limit" });
// Fixed-window counter, run INSIDE Redis as one atomic step:
//   1. INCR the counter for this client (a new key starts at 1)
//   2. if the key has no expiry yet, give it one (this starts the window)
//   3. return the count and the seconds left in the window
// Redis runs a script without interruption, so two requests can never
// interleave between the INCR and the EXPIRE.
const COUNT_SCRIPT = `
local count = redis.call("INCR", KEYS[1])
local ttl = redis.call("TTL", KEYS[1])
if ttl < 0 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { count, ttl }
`;

interface RateLimitOptions {
  name: string; // which limit this is, part of the Redis key
  limit: number; // max requests allowed per window
  windowSeconds: number; // length of the window
}

export function rateLimit({ name, limit, windowSeconds }: RateLimitOptions): RequestHandler {
  return async (req, res, next) => {
    const key = `rl:${name}:${req.ip ?? "unknown"}`;

    let count: number;
    let ttl: number;
    try {
      const result = (await redis.eval(COUNT_SCRIPT, {
        keys: [key],
        arguments: [String(windowSeconds)],
      })) as [number, number];
      [count, ttl] = result;
    } catch (err) {
      // Fail-open: a broken Redis must not block every request.
      log.error({ err }, "Redis failed, allowing request");
      return next();
    }

    res.set({
      "RateLimit-Limit": String(limit),
      "RateLimit-Remaining": String(Math.max(0, limit - count)),
      "RateLimit-Reset": String(ttl),
    });

    if (count > limit) {
      res.set("Retry-After", String(ttl));
      return next(new TooManyRequestsError(ttl));
    }
    next();
  };
}