import express from "express";
import type { Request, Response } from "express";
import { resolveLink } from "../services/links.js";
import { codeParamSchema } from "./links.js";
import { rateLimit } from "../middleware/rate-limit.js";
const router = express.Router();

// Redirects are cheap and frequent, so the limit is much higher: 120 per minute.
const redirectLimiter = rateLimit({ name: "redirect", limit: 120, windowSeconds: 60 });

router.get("/:code", redirectLimiter, async (req: Request, res: Response) => { 
    const { code } = codeParamSchema.parse(req.params);
    const originalUrl = await resolveLink(code);
    res.redirect(302, originalUrl);
});

export default router;