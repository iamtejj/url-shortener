import { Router } from "express";
import type { Request, Response } from "express";
import { createLink, getLink } from "../services/links.js";
import { rateLimit } from "../middleware/rate-limit.js";
import {
  codeParamSchema,
  createLinkSchema,
  cursorQuerySchema,
  offsetQuerySchema,
  statsQuerySchema,
} from "../schemas.js";
import { getClicksOffsetPage, getClicksPage, getLinkStats } from "../services/analytics.js";

const router = Router();

// Creating links is the expensive, abusable action: 10 per minute per client.
const createLimiter = rateLimit({ name: "create", limit: 10, windowSeconds: 60 });

router.post("/", createLimiter, async (req: Request, res: Response) => {
  // Throws ZodError on bad input; Express 5 forwards it to errorHandler (400).
  const { url } = createLinkSchema.parse(req.body);
  const link = await createLink(url);
  res.status(201).json(link);
});

router.get("/:code", async (req: Request, res: Response) => {
  const { code } = codeParamSchema.parse(req.params);
  const link = await getLink(code);
  res.json(link);
});

router.get("/:code/stats", async (req: Request, res: Response) => {
  const { code } = codeParamSchema.parse(req.params);
  const { days } = statsQuerySchema.parse(req.query);
  res.json(await getLinkStats(code, days));
});

// Cursor pagination: GET /links/:code/clicks?limit=20&cursor=...
router.get("/:code/clicks", async (req: Request, res: Response) => {
  const { code } = codeParamSchema.parse(req.params);
  const { limit, cursor } = cursorQuerySchema.parse(req.query);
  res.json(await getClicksPage(code, limit, cursor));
});

// Offset pagination, kept only so we can compare it: GET /links/:code/clicks-offset?page=2
router.get("/:code/clicks-offset", async (req: Request, res: Response) => {
  const { code } = codeParamSchema.parse(req.params);
  const { page, limit } = offsetQuerySchema.parse(req.query);
  res.json(await getClicksOffsetPage(code, page, limit));
});

export default router;