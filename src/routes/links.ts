import { Router } from "express";
import type { Request, Response } from "express";
import { z } from "zod";
import { createLink, getLink } from "../services/links.js";
import { rateLimit } from "../middleware/rate-limit.js";
import { getClicksOffsetPage, getClicksPage, getLinkStats } from "../services/analytics.js";

export const createLinkSchema = z.object({
  // Only http/https: a redirector must not send users to javascript:, ftp:, etc.
  url: z.url({ protocol: /^https?$/ }),
});

export const codeParamSchema = z.object({
  code: z.string().min(1).max(32),
});

export const statsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
});

export const cursorQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).optional(),
});

export const offsetQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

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
