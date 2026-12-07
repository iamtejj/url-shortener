import express from "express";
import type { Request, Response } from "express";
import linksRouter from "./routes/links.js";
import redirectRouter from "./routes/redirect.js";
import { errorHandler } from "./middleware/error-handler.js";
import { NotFoundError } from "./errors.js";
import { requestLogger } from "./middleware/request-logger.js";
import { checkReadiness } from "./services/health.js";

const app = express();
app.use(requestLogger); // first: every later log line for a request carries its id
app.use(express.json());

// Liveness: "is the process alive?" Never touches Postgres or Redis.
app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok" });
});

// Readiness: "can it serve traffic right now?" Checks Postgres and Redis.
// 503 tells a load balancer to stop sending requests to this instance.
app.get("/ready", async (_req: Request, res: Response) => {
  const report = await checkReadiness();
  res.status(report.status === "ok" ? 200 : 503).json(report);
});

app.use("/links", linksRouter);

// Short URLs are served from the root: GET /:code. Must come after /health and /links.
app.use(redirectRouter);

// Unknown routes -> 404 through the error handler
app.use((_req: Request, _res: Response) => {
  throw new NotFoundError("Route not found");
});

// Must be registered last
app.use(errorHandler);

export default app;
