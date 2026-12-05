import { pool } from "../db.js";

export interface ClickRecord {
  code: string;
  clickedAt: Date;
  ip: string | null;
  userAgent: string | null;
  referer: string | null;
}

export async function saveClick(click: ClickRecord): Promise<void> {
  await pool.query(
    "INSERT INTO clicks (code, clicked_at, ip, user_agent, referer) VALUES ($1, $2, $3, $4, $5)",
    [click.code, click.clickedAt, click.ip, click.userAgent, click.referer],
  );
}