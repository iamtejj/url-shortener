import { pinoHttp } from "pino-http";
import { logger } from "../logger.js";
import { resolveRequestId } from "../request-id.js";

// Runs for every request. It:
//  1. gives the request an id and sends it back in the X-Request-Id header,
//  2. attaches req.log, a logger that automatically includes that id,
//  3. writes ONE summary line when the response finishes (method, url, status, time).
export const requestLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const id = resolveRequestId(req.headers["x-request-id"]);
    res.setHeader("X-Request-Id", id);
    return id;
  },
  // 5xx = error, 4xx = warn, everything else = info
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return "error";
    if (res.statusCode >= 400) return "warn";
    return "info";
  },
  // Keep each log line short: only the fields we actually search by.
  serializers: {
    req: (req) => ({ id: req.id, method: req.method, url: req.url }),
    res: (res) => ({ statusCode: res.statusCode }),
  },
  // Do not log the health probes: they run every few seconds and drown real traffic.
  autoLogging: { ignore: (req) => req.url === "/health" || req.url === "/ready" },
});