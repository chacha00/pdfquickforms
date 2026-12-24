/**
 * Page numbers are a setting of the whole form, not separate text boxes, so they stay right
 * when pages are added, removed or reordered. Pure, unit tested.
 */
export type NumberPosition = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
export type NumberFormat = "n" | "page-n" | "n-of-total" | "page-n-of-total";

export interface PageNumbering {
  position: NumberPosition;
  format: NumberFormat;
  /** First page that gets a number (1 = the first page). */
  from: number;
  /** The number shown on that page. */
  start: number;
  size: number;
  color: string;
}

export const DEFAULT_NUMBERING: PageNumbering = { position: "bottom-center", format: "n", from: 1, start: 1, size: 10, color: "#374151" };

/** Text for the page at `index` (0-based), or null if that page isn't numbered. */
export function pageNumberText(n: PageNumbering, index: number, pageCount: number): string | null {
  const offset = index - (n.from - 1);
  if (offset < 0) return null;
  const num = n.start + offset;
  const last = n.start + pageCount - n.from;
  const text = n.format === "n" || n.format === "page-n" ? `${num}` : `${num} of ${last}`;
  return n.format.startsWith("page-") ? `Page ${text}` : text;
}

/** Anchor point (baseline) and alignment, in points from the page's top-left. */
export function pageNumberAnchor(n: PageNumbering, page: { width: number; height: number }): { x: number; y: number; align: "left" | "center" | "right" } {
  const [v, align] = n.position.split("-") as ["top" | "bottom", "left" | "center" | "right"];
  const side = Math.min(36, page.width / 8);
  const edge = Math.min(28, page.height / 8);
  return { align, x: align === "left" ? side : align === "right" ? page.width - side : page.width / 2, y: v === "top" ? edge + n.size * 0.7 : page.height - edge };
}
