import { describe, expect, it } from "vitest";
import { inkFromStroke, inkPoints, smoothLine, svgPath } from "../../src/lib/forms/ink";
import type { El, PageModel } from "../../src/lib/forms/model";
import { DEFAULT_NUMBERING, pageNumberAnchor, pageNumberText } from "../../src/lib/forms/pageNumbers";
import { cropElements, cropPage, fromView, toView, turnElement, turnPage, uncropPage } from "../../src/lib/forms/pageView";

const pdf: PageModel = { id: "p", kind: "pdf", index: 0, width: 600, height: 800 };
const el = (extra: Partial<El>): El => ({ id: "e", type: "text", pageId: "p", left: 100, top: 100, width: 50, height: 20, ...extra });

describe("crop and turn", () => {
  it("crops, keeps elements over the same spot, and restores", () => {
    const { page, area } = cropPage(pdf, { left: 50, top: 60, width: 400, height: 500 })!;
    expect(page).toMatchObject({ width: 400, height: 500, base: { width: 600, height: 800 }, crop: { left: 50, top: 60 } });
    const [moved] = cropElements([el({})], page, area);
    expect(moved).toMatchObject({ left: 50, top: 40 });
    expect(cropElements([el({ left: 0, top: 0 })], page, area)).toEqual([]);
    const back = uncropPage(page)!;
    expect(back.page).toMatchObject({ width: 600, height: 800 });
    expect(back.shift).toEqual({ x: 50, y: 60 });
  });

  it("trims a cover box instead of sliding it off what it covers", () => {
    const { page, area } = cropPage(pdf, { left: 120, top: 0, width: 400, height: 800 })!;
    expect(cropElements([el({ type: "whiteout" })], page, area)[0]).toMatchObject({ left: 0, width: 30 });
  });

  it("refuses a crop that leaves almost nothing", () => {
    expect(cropPage(pdf, { left: 0, top: 0, width: 20, height: 500 })).toBeNull();
  });

  it("toView and fromView are opposites for every turn, also after cropping a turned page", () => {
    let p: PageModel = { ...pdf };
    for (let i = 0; i < 4; i++) {
      const c = cropPage(p, { left: 10, top: 20, width: p.width - 40, height: p.height - 30 })!.page;
      const b = { left: 200, top: 210, width: 30, height: 12 };
      const round = fromView(c, toView(c, b));
      for (const k of ["left", "top", "width", "height"] as const) expect(round[k]).toBeCloseTo(b[k]);
      p = turnPage(p);
    }
    expect(p).toMatchObject({ width: 600, height: 800, turn: 0 });
  });

  it("four turns put a drawing and a cover box back where they were", () => {
    let p: PageModel = { ...pdf };
    let ink = el({ type: "ink", points: [0, 0, 1, 0.25] });
    let box = el({ type: "whiteout" });
    for (let i = 0; i < 4; i++) {
      ink = turnElement(ink, p);
      box = turnElement(box, p);
      p = turnPage(p);
    }
    expect(ink).toMatchObject({ left: 100, top: 100, width: 50, height: 20, points: [0, 0, 1, 0.25] });
    expect(box).toMatchObject({ left: 100, top: 100, width: 50, height: 20 });
  });
});

describe("drawing", () => {
  it("keeps the points where the pointer went", () => {
    const line = inkFromStroke([[10, 10], [50, 40], [90, 10]], 3, { width: 600, height: 800 });
    const pts = inkPoints(line.points, line);
    expect(pts[1]![0]).toBeCloseTo(50, 1);
    expect(pts[1]![1]).toBeCloseTo(40, 1);
  });
  it("draws a dot for a click and nothing for no points", () => {
    expect(smoothLine([[5, 5]])!.curves).toHaveLength(1);
    expect(svgPath([])).toBe("");
  });
});

describe("page numbers", () => {
  it("starts where asked and counts to the right total", () => {
    const n = { ...DEFAULT_NUMBERING, from: 2, start: 1, format: "page-n-of-total" as const };
    expect([0, 1, 2, 3].map((i) => pageNumberText(n, i, 4))).toEqual([null, "Page 1 of 3", "Page 2 of 3", "Page 3 of 3"]);
  });
  it("anchors to the chosen edge", () => {
    expect(pageNumberAnchor({ ...DEFAULT_NUMBERING, position: "top-right" }, { width: 612, height: 792 })).toMatchObject({ x: 576, align: "right" });
  });
});
