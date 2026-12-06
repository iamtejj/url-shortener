import express from "express";
import type { Request, Response } from "express";
import { resolveLink } from "../services/links.js";
import { codeParamSchema } from "../schemas.js";
import { rateLimit } from "../middleware/rate-limit.js";
import { enqueueClick } from "../queue/clicks.js";

const router = express.Router();

// Redirects are cheap and frequent, so the limit is much higher: 120 per minute.
const redirectLimiter = rateLimit({ name: "redirect", limit: 120, windowSeconds: 60 });

router.get("/:code", redirectLimiter, async (req: Request, res: Response) => { 
    const { code } = codeParamSchema.parse(req.params);
    const originalUrl = await resolveLink(code);
    // Not awaited on purpose: the visitor must not wait for analytics.
    // enqueueClick never throws, so nothing can go wrong here.
    void enqueueClick({
        code,
        clickedAt: new Date().toISOString(),
        ip: req.ip ?? null,
        userAgent: req.get("user-agent") ?? null,
        referer: req.get("referer") ?? null,
    });
    res.redirect(302, originalUrl);
});

export default router;