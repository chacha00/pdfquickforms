/** Freehand drawings: a smoothed line through the points the pointer visited. Pure, unit tested. */
import type { DisplayBox } from "../coordinates/geometry";

export type Pt = [number, number];

export const INK_COLORS: { name: string; hex: string }[] = [
  { name: "Black", hex: "#111827" },
  { name: "Blue", hex: "#1d4ed8" },
  { name: "Red", hex: "#dc2626" },
  { name: "Green", hex: "#15803d" },
];
export const INK_WIDTHS: { name: string; pt: number }[] = [
  { name: "Thin", pt: 1.5 },
  { name: "Medium", pt: 3 },
  { name: "Thick", pt: 6 },
];

/** Turn a stroke (page points) into an element box plus points stored as fractions of that box. */
export function inkFromStroke(stroke: Pt[], lineWidth: number, page: { width: number; height: number }): DisplayBox & { points: number[] } {
  const kept: Pt[] = [];
  stroke.forEach((p, i) => {
    const last = kept[kept.length - 1];
    if (!last || i === stroke.length - 1 || Math.hypot(p[0] - last[0], p[1] - last[1]) >= 0.7) kept.push(p);
  });
  const pad = lineWidth / 2 + 1;
  const xs = kept.map((p) => p[0]);
  const ys = kept.map((p) => p[1]);
  const left = Math.max(0, Math.min(...xs) - pad);
  const top = Math.max(0, Math.min(...ys) - pad);
  const width = Math.max(1, Math.min(page.width, Math.max(...xs) + pad) - left);
  const height = Math.max(1, Math.min(page.height, Math.max(...ys) + pad) - top);
  const f = (n: number) => Math.round(n * 1e5) / 1e5;
  return { left, top, width, height, points: kept.flatMap(([x, y]) => [f((x - left) / width), f((y - top) / height)]) };
}

/** The element's points at its current size, relative to the box (or offset by left/top). */
export function inkPoints(points: number[], box: DisplayBox): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i + 1 < points.length; i += 2) out.push([box.left + points[i]! * box.width, box.top + points[i + 1]! * box.height]);
  return out;
}

export interface SmoothLine {
  start: Pt;
  curves: { c1: Pt; c2: Pt; end: Pt }[];
}

/** Smooth a stroke into cubic curves (quadratics through the midpoints, raised to cubics as PDF needs). */
export function smoothLine(pts: Pt[]): SmoothLine | null {
  const start = pts[0];
  if (!start) return null;
  const curves: SmoothLine["curves"] = [];
  let from = start;
  const add = (ctrl: Pt, end: Pt) => {
    const third = (a: Pt): Pt => [a[0] + (2 / 3) * (ctrl[0] - a[0]), a[1] + (2 / 3) * (ctrl[1] - a[1])];
    curves.push({ c1: third(from), c2: third(end), end });
    from = end;
  };
  if (pts.length === 1) add(start, start); // a dot
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i]!;
    const next = pts[i + 1];
    add(p, next ? [(p[0] + next[0]) / 2, (p[1] + next[1]) / 2] : p);
  }
  return { start, curves };
}

export function svgPath(pts: Pt[]): string {
  const l = smoothLine(pts);
  if (!l) return "";
  const n = (p: Pt) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
  return `M${n(l.start)}${l.curves.map((c) => `C${n(c.c1)} ${n(c.c2)} ${n(c.end)}`).join("")}`;
}
