// Business logic for reading analytics. Routes call this; this calls repositories.
import { findLinkByCode } from "../repositories/links.js";
import {
  countClicks,
  countClicksPerDay,
  listClicksAfter,
  listClicksOffset,
  topReferrers,
} from "../repositories/clicks.js";
import type { ClickRow, DayCount, ReferrerCount } from "../repositories/clicks.js";
import { NotFoundError } from "../errors.js";
import { decodeCursor, encodeCursor } from "../cursor.js";

async function assertLinkExists(code: string): Promise<void> {
  const link = await findLinkByCode(code);
  if (!link) throw new NotFoundError(`Link '${code}' not found`);
}

export interface LinkStats {
  code: string;
  totalClicks: number;
  clicksPerDay: DayCount[];
  topReferrers: ReferrerCount[];
}

export async function getLinkStats(code: string, days: number): Promise<LinkStats> {
  await assertLinkExists(code);
  // The three queries don't depend on each other, so run them at the same time.
  const [totalClicks, clicksPerDay, referrers] = await Promise.all([
    countClicks(code),
    countClicksPerDay(code, days),
    topReferrers(code, 5),
  ]);
  return { code, totalClicks, clicksPerDay, topReferrers: referrers };
}

export interface CursorPage {
  items: ClickRow[];
  nextCursor: string | null; // null = no more pages
}

export async function getClicksPage(
  code: string,
  limit: number,
  cursor: string | undefined,
): Promise<CursorPage> {
  await assertLinkExists(code);
  const decoded = cursor ? decodeCursor(cursor) : null;
  // Ask for ONE extra row. If we get it, we know another page exists.
  const rows = await listClicksAfter(code, limit + 1, decoded);
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];
  return { items, nextCursor: hasMore && last ? encodeCursor(last) : null };
}

export interface OffsetPage {
  items: ClickRow[];
  page: number;
  limit: number;
  total: number;
}

export async function getClicksOffsetPage(code: string, page: number, limit: number): Promise<OffsetPage> {
  await assertLinkExists(code);
  const [items, total] = await Promise.all([
    listClicksOffset(code, limit, (page - 1) * limit),
    countClicks(code),
  ]);
  return { items, page, limit, total };
}