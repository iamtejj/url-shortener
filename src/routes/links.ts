import { Router } from "express";
import type { Request, Response } from "express";
import { z } from "zod";
import { createLink, getLink } from "../services/links.js";
import { rateLimit } from "../middleware/rate-limit.js";

export const createLinkSchema = z.object({
  // Only http/https: a redirector must not send users to javascript:, ftp:, etc.
  url: z.url({ protocol: /^https?$/ }),
});

export const codeParamSchema = z.object({
  code: z.string().min(1).max(32),
});

const router = Router();

// POST /links  -> create a short link (dummy response for now)
// router.get("/", async (_req:Request, res:Response, next: NextFunction) => {
//     res.json({ message: "Hello from /links" });
// });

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

export default router;
