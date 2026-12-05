import { pool } from "../db.js";

export interface ClickRecord {
  code: string;
  clickedAt: Date;
  ip: string | null;
  userAgent: string | null;
  referer: string | null;
}
export interface ClickRow {
  id: number;
  code: string;
  clickedAt: Date;
  ip: string | null;
  userAgent: string | null;
  referer: string | null;
}

function toClickRow(row: any): ClickRow {
  return {
    id: Number(row.id), // BIGINT comes back from pg as a string
    code: row.code,
    clickedAt: row.clicked_at,
    ip: row.ip,
    userAgent: row.user_agent,
    referer: row.referer,
  };
}

export async function countClicks(code: string): Promise<number> {
  const result = await pool.query("SELECT COUNT(*) AS total FROM clicks WHERE code = $1", [code]);
  return Number(result.rows[0].total); // COUNT is BIGINT -> string
}

export interface DayCount {
  day: string; // "2026-12-05"
  clicks: number;
}

export async function countClicksPerDay(code: string, days: number): Promise<DayCount[]> {
  const result = await pool.query(
    `SELECT to_char(clicked_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
            COUNT(*) AS clicks
       FROM clicks
      WHERE code = $1
        AND clicked_at >= now() - make_interval(days => $2)
      GROUP BY day
      ORDER BY day`,
    [code, days],
  );
  return result.rows.map((r) => ({ day: r.day, clicks: Number(r.clicks) }));
}

export interface ReferrerCount {
  referrer: string;
  clicks: number;
}

export async function topReferrers(code: string, limit: number): Promise<ReferrerCount[]> {
  const result = await pool.query(
    `SELECT COALESCE(NULLIF(referer, ''), '(direct)') AS referrer,
            COUNT(*) AS clicks
       FROM clicks
      WHERE code = $1
      GROUP BY referrer
      ORDER BY clicks DESC, referrer
      LIMIT $2`,
    [code, limit],
  );
  return result.rows.map((r) => ({ referrer: r.referrer, clicks: Number(r.clicks) }));
}

// Offset pagination: simple, but Postgres must walk past all skipped rows.
export async function listClicksOffset(code: string, limit: number, offset: number): Promise<ClickRow[]> {
  const result = await pool.query(
    `SELECT id, code, clicked_at, ip, user_agent, referer
       FROM clicks
      WHERE code = $1
      ORDER BY clicked_at DESC, id DESC
      LIMIT $2 OFFSET $3`,
    [code, limit, offset],
  );
  return result.rows.map(toClickRow);
}
export interface ClickCursor {
  clickedAt: Date;
  id: number;
}


// Cursor (keyset) pagination: "give me the rows after THIS one".
// The row comparison (a, b) < ($2, $3) lets the index jump straight there.
export async function listClicksAfter(
  code: string,
  limit: number,
  cursor: ClickCursor | null,
): Promise<ClickRow[]> {
  const result = cursor
    ? await pool.query(
        `SELECT id, code, clicked_at, ip, user_agent, referer
           FROM clicks
          WHERE code = $1 AND (clicked_at, id) < ($2, $3)
          ORDER BY clicked_at DESC, id DESC
          LIMIT $4`,
        [code, cursor.clickedAt, cursor.id, limit],
      )
    : await pool.query(
        `SELECT id, code, clicked_at, ip, user_agent, referer
           FROM clicks
          WHERE code = $1
          ORDER BY clicked_at DESC, id DESC
          LIMIT $2`,
        [code, limit],
      );
  return result.rows.map(toClickRow);
}
export async function saveClick(click: ClickRecord): Promise<void> {
  await pool.query(
    "INSERT INTO clicks (code, clicked_at, ip, user_agent, referer) VALUES ($1, $2, $3, $4, $5)",
    [click.code, click.clickedAt, click.ip, click.userAgent, click.referer],
  );
}