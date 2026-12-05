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
import { AppError, NotFoundError } from "../errors.js";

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

// ---- cursor helpers: the cursor is just "clickedAt|id" made opaque with base64url ----

function encodeCursor(row: ClickRow): string {
  return Buffer.from(`${row.clickedAt.toISOString()}|${row.id}`).toString("base64url");
}

function decodeCursor(cursor: string): { clickedAt: Date; id: number } {
  const [iso, idText] = Buffer.from(cursor, "base64url").toString().split("|");
  const clickedAt = new Date(iso ?? "");
  const id = Number(idText);
  if (Number.isNaN(clickedAt.getTime()) || !Number.isInteger(id)) {
    throw new AppError(400, "INVALID_CURSOR", "cursor is not valid");
  }
  return { clickedAt, id };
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