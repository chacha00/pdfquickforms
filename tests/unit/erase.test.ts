import { describe, expect, it } from "vitest";
import { coverColor, dragBox, edgePoints } from "../../src/features/editor/erase";

describe("eraser helpers", () => {
  it("makes the same box whichever corner the drag starts from", () => {
    const box = { left: 10, top: 20, width: 30, height: 5 };
    expect(dragBox({ x: 10, y: 20 }, { x: 40, y: 25 })).toEqual(box);
    expect(dragBox({ x: 40, y: 25 }, { x: 10, y: 20 })).toEqual(box);
    expect(dragBox({ x: 40, y: 20 }, { x: 10, y: 25 })).toEqual(box);
  });

  it("covers with the page's own color, ignoring stray dark pixels from nearby text", () => {
    const cream: [number, number, number] = [250, 244, 225];
    expect(coverColor([cream, cream, [0, 0, 0], cream, [20, 20, 20], cream])).toBe("#faf4e1");
    expect(coverColor([[255, 255, 255], [254, 255, 253], [0, 0, 0]])).toBe("#ffffff");
  });

  it("prefers the lighter color on a tie and falls back to white", () => {
    expect(coverColor([[0, 0, 0], [255, 255, 255]])).toBe("#ffffff");
    expect(coverColor([])).toBe("#ffffff");
  });

  it("samples 8 points just outside the box, kept on the page", () => {
    const pts = edgePoints({ left: 0, top: 100, width: 50, height: 10 }, 612, 792);
    expect(pts).toHaveLength(8);
    expect(pts.every((p) => p.x >= 0 && p.x <= 612 && p.y >= 0 && p.y <= 792)).toBe(true);
    expect(pts).toContainEqual({ x: 0, y: 98 });
    expect(pts).toContainEqual({ x: 52, y: 112 });
  });
});
