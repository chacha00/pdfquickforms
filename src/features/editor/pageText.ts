import type { PDFDocumentProxy } from "pdfjs-dist";
import type { PageModel, StandardFontFamily } from "../../lib/forms/model";
import { boxesOverlap, pageView, viewOrigin } from "../../lib/forms/pageView";

/** One line of existing text on an uploaded page, in display space (points, top-left origin). */
export interface TextLine {
  text: string;
  left: number;
  /** Baseline y. */
  baseline: number;
  width: number;
  /** Font size (pt). */
  size: number;
  font: StandardFontFamily;
  bold: boolean;
  italic: boolean;
}

interface Run {
  str: string;
  x: number;
  y: number;
  width: number;
  size: number;
  font: StandardFontFamily;
  bold: boolean;
  italic: boolean;
}

function familyOf(cssFamily: string | undefined, name: string): StandardFontFamily {
  const f = `${cssFamily ?? ""} ${name}`.toLowerCase();
  if (/mono|courier/.test(f)) return "courier";
  if (/serif/.test(f) && !/sans/.test(f)) return "times";
  if (/times|georgia|garamond|roman/.test(f)) return "times";
  return "helvetica";
}

/** Join pdf.js text items that sit on the same baseline and are close together into lines. */
export function groupLines(runs: Run[]): TextLine[] {
  const sorted = runs.filter((r) => r.str.trim()).sort((a, b) => Math.round(a.y / 2) - Math.round(b.y / 2) || a.x - b.x);
  const out: (TextLine & { end: number })[] = [];
  let cur: (TextLine & { end: number }) | null = null;
  for (const r of sorted) {
    const sameLine = cur && Math.abs(r.y - cur.baseline) < Math.max(cur.size, r.size) * 0.35;
    const gap = cur ? r.x - cur.end : 0;
    if (cur && sameLine && gap < Math.max(cur.size, r.size) * 1.2 && gap > -cur.size) {
      const needsSpace = gap > r.size * 0.15 && !cur.text.endsWith(" ") && !r.str.startsWith(" ");
      cur.text += (needsSpace ? " " : "") + r.str;
      cur.end = Math.max(cur.end, r.x + r.width);
      cur.width = cur.end - cur.left;
      cur.size = Math.max(cur.size, r.size);
      continue;
    }
    if (cur) out.push(cur);
    cur = { text: r.str, left: r.x, baseline: r.y, width: r.width, size: r.size, font: r.font, bold: r.bold, italic: r.italic, end: r.x + r.width };
  }
  if (cur) out.push(cur);
  return out.map(({ end: _end, ...l }) => ({ ...l, text: l.text.replace(/\s+/g, " ").trim() })).filter((l) => l.text && l.width > 0.5);
}

/** Lines of a page as it's shown now (cropped or turned): moved to match, hidden ones left out. */
export async function visibleTextLines(doc: PDFDocumentProxy, page: PageModel): Promise<TextLine[]> {
  if (page.kind !== "pdf") return [];
  const lines = await pageTextLines(doc, page.index, pageView(page).turn);
  const o = viewOrigin(page);
  return lines
    .map((l) => ({ ...l, left: l.left - o.x, baseline: l.baseline - o.y }))
    .filter((l) => boxesOverlap({ left: l.left, top: l.baseline - l.size, width: l.width, height: l.size }, { left: 0, top: 0, width: page.width, height: page.height }));
}

/** Lines of horizontal text on one page of the uploaded PDF (page index is 0-based), after turning it by `turn`. */
export async function pageTextLines(doc: PDFDocumentProxy, index: number, turn = 0): Promise<TextLine[]> {
  const { Util } = await import("pdfjs-dist");
  const page = await doc.getPage(index + 1);
  const vp = page.getViewport({ scale: 1, rotation: (page.rotate + turn) % 360 });
  const content = await page.getTextContent();
  const runs: Run[] = [];
  for (const item of content.items) {
    if (!("str" in item) || !item.str) continue;
    const tx = Util.transform(vp.transform, item.transform);
    const len = Math.hypot(tx[0], tx[1]) || 1;
    if (Math.abs(tx[1] / len) > 0.1 || tx[0] < 0) continue; // horizontal, left-to-right only
    const style = content.styles[item.fontName];
    const name = item.fontName ?? "";
    runs.push({
      str: item.str,
      x: tx[4],
      y: tx[5],
      width: item.width,
      size: Math.hypot(tx[2], tx[3]),
      font: familyOf(style?.fontFamily, name),
      bold: /bold|black|heavy/i.test(name),
      italic: /italic|oblique/i.test(name),
    });
  }
  page.cleanup();
  return groupLines(runs);
}
