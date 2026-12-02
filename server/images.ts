// Screenshots in tool results are stored as data: URLs, which made a session's event list megabytes (a browser-heavy
// session was 98% base64). The event list and live pushes send a small URL instead; the image itself is served once
// from its own endpoint and cached by the browser (events never change, so the URL is immutable).
import type { EventRow } from "./db";

export const imageUrl = (sessionId: string, seq: number, i: number) => `/api/sessions/${sessionId}/events/${seq}/images/${i}`;

/** The row with any data: URL screenshots replaced by their image URLs (the original row is not changed). */
export function linkImages(row: EventRow): EventRow {
  const e = row.event;
  if (e.type !== "tool_result" || !e.images?.some((u) => u.startsWith("data:"))) return row;
  const images = e.images.map((u, i) => (u.startsWith("data:") ? imageUrl(row.session_id, row.seq, i) : u));
  return { ...row, event: { ...e, images } };
}

const SAFE = /^image\/(png|jpeg|gif|webp)$/;

/** Decode a base64 data: URL of a raster image; null for anything else (no SVG/HTML served from our origin). */
export function decodeImage(u: string): { type: string; bytes: Buffer } | null {
  const m = u.match(/^data:([\w/+.-]+);base64,(.*)$/s);
  if (!m || !SAFE.test(m[1])) return null;
  return { type: m[1], bytes: Buffer.from(m[2], "base64") };
}
