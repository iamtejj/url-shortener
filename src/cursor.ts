// Cursor helpers for pagination. Pure code: no database, so it is easy to unit test.
// The cursor is just "clickedAt|id" made opaque with base64url.
import { AppError } from "./errors.js";

export interface CursorPosition {
  clickedAt: Date;
  id: number;
}

export function encodeCursor(row: CursorPosition): string {
  return Buffer.from(`${row.clickedAt.toISOString()}|${row.id}`).toString("base64url");
}

export function decodeCursor(cursor: string): CursorPosition {
  const [iso, idText] = Buffer.from(cursor, "base64url").toString().split("|");
  const clickedAt = new Date(iso ?? "");
  const id = Number(idText);
  if (Number.isNaN(clickedAt.getTime()) || !Number.isInteger(id)) {
    throw new AppError(400, "INVALID_CURSOR", "cursor is not valid");
  }
  return { clickedAt, id };
}