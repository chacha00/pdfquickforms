/**
 * Cropped and turned pages. A PDF page keeps its original size in `base`; `crop` is the visible
 * part of the original (in the original's display space) and `turn` is the extra clockwise
 * rotation. `width`/`height` are always the size as shown. Pure, unit tested.
 */
import type { DisplayBox } from "../coordinates/geometry";
import { clampBox } from "../coordinates/geometry";
import type { El, PageModel } from "./model";

export type Turn = 0 | 90 | 180 | 270;
type Size = { width: number; height: number };

/** Smallest side a crop may leave (half an inch). */
export const MIN_CROP = 36;

/** Turn a box clockwise together with the page it's on (`size` = the page before turning). */
export function turnBox(b: DisplayBox, size: Size, turn: Turn): DisplayBox {
  switch (turn) {
    case 0:
      return b;
    case 90:
      return { left: size.height - b.top - b.height, top: b.left, width: b.height, height: b.width };
    case 180:
      return { left: size.width - b.left - b.width, top: size.height - b.top - b.height, width: b.width, height: b.height };
    case 270:
      return { left: b.top, top: size.width - b.left - b.width, width: b.height, height: b.width };
  }
}

const turned = (s: Size, turn: Turn): Size => (turn === 90 || turn === 270 ? { width: s.height, height: s.width } : { width: s.width, height: s.height });

/** Original size, visible part and extra rotation of a page. */
export function pageView(p: PageModel): { base: Size; crop: DisplayBox; turn: Turn; changed: boolean } {
  if (p.kind === "blank") return { base: p, crop: { left: 0, top: 0, width: p.width, height: p.height }, turn: 0, changed: false };
  const base = p.base ?? { width: p.width, height: p.height };
  const turn = p.turn ?? 0;
  return { base, crop: p.crop ?? { left: 0, top: 0, ...base }, turn, changed: !!p.crop || turn !== 0 };
}

/** Where a box on the original page appears on the cropped/turned page. */
export function toView(p: PageModel, b: DisplayBox): DisplayBox {
  const v = pageView(p);
  return v.changed ? turnBox({ ...b, left: b.left - v.crop.left, top: b.top - v.crop.top }, v.crop, v.turn) : b;
}

/** The reverse of toView: a box on the page as shown, on the original page. */
export function fromView(p: PageModel, b: DisplayBox): DisplayBox {
  const v = pageView(p);
  if (!v.changed) return b;
  const back = turnBox(b, p, ((360 - v.turn) % 360) as Turn);
  return { ...back, left: back.left + v.crop.left, top: back.top + v.crop.top };
}

/** Top-left of the visible part on the whole page after turning (0,0 unless cropped). */
export function viewOrigin(p: PageModel): { x: number; y: number } {
  const v = pageView(p);
  const b = turnBox(v.crop, v.base, v.turn);
  return { x: b.left, y: b.top };
}

export const boxesOverlap = (a: DisplayBox, b: DisplayBox) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

function intersect(a: DisplayBox, page: Size): DisplayBox {
  const left = Math.max(0, a.left);
  const top = Math.max(0, a.top);
  return { left, top, width: Math.min(page.width, a.left + a.width) - left, height: Math.min(page.height, a.top + a.height) - top };
}

/** Crop a page to `area` (as shown now). Returns null if what's left would be too small. */
export function cropPage(p: PageModel, area: DisplayBox): { page: PageModel; area: DisplayBox } | null {
  const a = intersect(area, p);
  if (a.width < MIN_CROP || a.height < MIN_CROP) return null;
  if (p.kind === "blank") return { page: { ...p, width: a.width, height: a.height }, area: a };
  return { page: { ...p, base: pageView(p).base, crop: fromView(p, a), width: a.width, height: a.height }, area: a };
}

/** Move the page's elements after a crop. Anything left completely outside is removed. */
export function cropElements(els: El[], page: PageModel, area: DisplayBox): El[] {
  return els.flatMap((e) => {
    if (e.pageId !== page.id) return [e];
    if (!boxesOverlap(e, area)) return [];
    const moved = { ...e, left: e.left - area.left, top: e.top - area.top };
    if (e.type === "ink") return [moved];
    // Cover boxes are trimmed (moving one would uncover what it hides); everything else slides inside.
    const cover = e.type === "whiteout" || e.type === "highlight" || e.type === "rect";
    return [{ ...moved, ...(cover ? intersect(moved, page) : clampBox(moved, page)) }];
  });
}

/** Show the whole original page again. `shift` is how far elements must move to stay in place. */
export function uncropPage(p: PageModel): { page: PageModel; shift: { x: number; y: number } } | null {
  if (p.kind !== "pdf" || !p.crop) return null;
  const v = pageView(p);
  const { crop: _crop, ...rest } = p;
  return { page: { ...rest, ...turned(v.base, v.turn) }, shift: viewOrigin(p) };
}

/** Turn a page of the uploaded PDF 90° clockwise. */
export function turnPage(p: PageModel): PageModel {
  if (p.kind !== "pdf") return p;
  const v = pageView(p);
  return { ...p, base: v.base, turn: ((v.turn + 90) % 360) as Turn, width: p.height, height: p.width };
}

/** Move an element with its page when the page turns 90° clockwise. Text and fields stay upright. */
export function turnElement(e: El, before: Size): El {
  const box = turnBox(e, before, 90);
  if (e.type === "ink") {
    const pts = e.points ?? [];
    const points: number[] = [];
    for (let i = 0; i + 1 < pts.length; i += 2) points.push(1 - pts[i + 1]!, pts[i]!);
    return { ...e, ...box, points };
  }
  if (e.type === "whiteout" || e.type === "highlight" || e.type === "rect") return { ...e, ...box };
  const upright = { left: box.left + (box.width - e.width) / 2, top: box.top + (box.height - e.height) / 2, width: e.width, height: e.height };
  return { ...e, ...clampBox(upright, { width: before.height, height: before.width }) };
}
