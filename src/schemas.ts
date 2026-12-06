// Request-validation schemas. Pure code: no database, no Redis, so it is easy to unit test.
import { z } from "zod";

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