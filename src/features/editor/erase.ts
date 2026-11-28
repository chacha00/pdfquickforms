/** Helpers for the Eraser tool (drag over part of an uploaded page to cover it). */

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The box between two drag points, in page points (either corner can come first). */
export function dragBox(a: { x: number; y: number }, b: { x: number; y: number }): Box {
  return { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}

const hex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");

/**
 * Choose the cover color from pixels sampled around the edge of the erased area:
 * the most common color (so a tinted page stays tinted), lightest on a tie.
 * Colors within a few shades count as the same. Falls back to white.
 */
export function coverColor(samples: [number, number, number][]): string {
  if (!samples.length) return "#ffffff";
  const groups = new Map<string, { n: number; sum: [number, number, number] }>();
  for (const [r, g, b] of samples) {
    const key = [r, g, b].map((v) => Math.round(v / 16)).join(",");
    const gr = groups.get(key) ?? { n: 0, sum: [0, 0, 0] };
    gr.n++;
    gr.sum[0] += r;
    gr.sum[1] += g;
    gr.sum[2] += b;
    groups.set(key, gr);
  }
  let best: { n: number; rgb: [number, number, number]; light: number } | null = null;
  for (const { n, sum } of groups.values()) {
    const rgb = sum.map((v) => v / n) as [number, number, number];
    const light = rgb[0] + rgb[1] + rgb[2];
    if (!best || n > best.n || (n === best.n && light > best.light)) best = { n, rgb, light };
  }
  // The page image is a JPEG, so plain white paper comes back a shade off: keep it pure white.
  if (best!.rgb.every((v) => v >= 248)) return "#ffffff";
  return `#${best!.rgb.map(hex).join("")}`;
}

/** Points just outside the box's edges (corners and edge midpoints), in page points. */
export function edgePoints(b: Box, pageW: number, pageH: number, pad = 2): { x: number; y: number }[] {
  const xs = [b.left - pad, b.left + b.width / 2, b.left + b.width + pad];
  const ys = [b.top - pad, b.top + b.height / 2, b.top + b.height + pad];
  const out: { x: number; y: number }[] = [];
  for (const x of xs) for (const y of ys) if (!(x === xs[1] && y === ys[1])) out.push({ x: Math.max(0, Math.min(pageW - 0.5, x)), y: Math.max(0, Math.min(pageH - 0.5, y)) });
  return out;
}

/** Read the page image's colors at the given page points (empty if the image isn't ready). */
export function sampleImage(img: HTMLImageElement | null, pts: { x: number; y: number }[], pageW: number): [number, number, number][] {
  if (!img || !img.complete || !img.naturalWidth) return [];
  try {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return [];
    ctx.drawImage(img, 0, 0);
    const k = img.naturalWidth / pageW;
    const out = pts.map((p) => {
      const d = ctx.getImageData(Math.floor(p.x * k), Math.floor(p.y * k), 1, 1).data;
      return [d[0] ?? 255, d[1] ?? 255, d[2] ?? 255] as [number, number, number];
    });
    c.width = c.height = 0;
    return out;
  } catch {
    return [];
  }
}
