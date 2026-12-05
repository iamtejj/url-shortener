// Shared by the web server (producer) and the worker (consumer).
// Kept in its own file so importing it does not open any Redis connection.

export const CLICK_QUEUE = "clicks";

// The data stored inside each job. It must be plain JSON, so the date is a string.
export interface ClickJob {
  code: string;
  clickedAt: string; // ISO date string
  ip: string | null;
  userAgent: string | null;
  referer: string | null;
}