import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
import { combinePdfs } from "../../src/lib/pdf/forms/combine";
import { exportProject } from "../../src/lib/pdf/forms/exportProject";
import { fillPdf } from "../../src/lib/pdf/forms/inspect";
import { cropPage, toView, turnPage } from "../../src/lib/forms/pageView";
import { DEFAULT_NUMBERING } from "../../src/lib/forms/pageNumbers";
import type { El, PageModel, Project } from "../../src/lib/forms/model";

const el = (type: El["type"], extra: Partial<El>): El => ({ id: Math.random().toString(36), type, pageId: "p1", left: 72, top: 72, width: 200, height: 22, font: "helvetica", fontSize: 11, color: "#000000", ...extra });
const project = (pages: PageModel[], elements: El[], extra: Partial<Project> = {}): Project => ({ version: 1, id: "t", name: "Test", pages, elements, existingValues: {}, ...extra });
const blank: PageModel = { id: "p1", kind: "blank", width: 612, height: 792 };
const fixture = (n: string) => new Uint8Array(readFileSync(`tests/fixtures/files/${n}`));

/** What PDF.js (Firefox) shows: page sizes, where each text starts, annotations. */
async function view(bytes: Uint8Array) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: bytes.slice(), standardFontDataUrl: "node_modules/pdfjs-dist/standard_fonts/" }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const text = (await page.getTextContent()).items.flatMap((t) => {
      if (!("str" in t) || !t.str.trim()) return [];
      const m = pdfjs.Util.transform(vp.transform, t.transform);
      return [{ str: t.str, x: m[4] as number, y: m[5] as number, upright: Math.abs(m[1] as number) < 0.01 && (m[0] as number) > 0 }];
    });
    pages.push({ width: vp.width, height: vp.height, text, annots: (await page.getAnnotations()) as Record<string, unknown>[] });
  }
  await doc.loadingTask.destroy();
  return pages;
}

async function formPdf(name: string, value: string) {
  const d = await PDFDocument.create();
  const f = d.getForm().createTextField(name);
  f.setText(value);
  f.addToPage(d.addPage([400, 500]), { x: 50, y: 400, width: 200, height: 20 });
  return d.save();
}

describe("crop and turn in the exported PDF", () => {
  for (const rotate of [0, 90, 180, 270]) {
    for (const turns of [0, 1, 2, 3]) {
      it(`page with /Rotate ${rotate}, turned ${turns}×, then cropped: size and positions match the editor`, async () => {
        const src = await PDFDocument.create();
        const pg = src.addPage([500, 700]);
        pg.setRotation(degrees(rotate));
        pg.drawText("MARK", { x: 220, y: 330, size: 10, font: await src.embedFont(StandardFonts.Helvetica) });
        const source = await src.save();
        const before = (await view(source))[0]!;
        let page: PageModel = { id: "p1", kind: "pdf", index: 0, width: before.width, height: before.height };
        for (let i = 0; i < turns; i++) page = turnPage(page);
        page = cropPage(page, { left: 40, top: 60, width: page.width - 100, height: page.height - 90 })!.page;
        const { bytes } = await exportProject({ source, project: project([page], [el("paragraph", { value: "ADDED", left: 30, top: 50 })]), images: {} });
        const after = (await view(bytes))[0]!;
        expect([after.width, after.height]).toEqual([page.width, page.height]);
        const m0 = before.text[0]!;
        const want = toView(page, { left: m0.x, top: m0.y, width: 0, height: 0 });
        const m1 = after.text.find((t) => t.str === "MARK")!;
        expect(m1.x).toBeCloseTo(want.left, 1);
        expect(m1.y).toBeCloseTo(want.top, 1);
        const added = after.text.find((t) => t.str === "ADDED")!;
        expect(added.x).toBeCloseTo(30, 1);
        expect(added.y).toBeCloseTo(50 + 0.8 * 11, 1);
        expect(added.upright).toBe(true);
      });
    }
  }

  it("a copy of a cropped page can stay uncropped", async () => {
    const src = await PDFDocument.create();
    src.addPage([500, 700]);
    const plain: PageModel = { id: "p1", kind: "pdf", index: 0, width: 500, height: 700 };
    const cropped = cropPage(plain, { left: 10, top: 10, width: 300, height: 300 })!.page;
    const { bytes } = await exportProject({ source: await src.save(), project: project([cropped, { ...plain, id: "p2" }], []), images: {} });
    expect((await view(bytes)).map((p) => [p.width, p.height])).toEqual([[300, 300], [500, 700]]);
  });
});

describe("drawings, comments and page numbers", () => {
  it("a comment is a real PDF note with its text; an empty one is left out", async () => {
    const { bytes, summary } = await exportProject({ source: null, project: project([blank], [el("note", { value: "Check this – ünïcode ✓", width: 22, color: "#facc15" }), el("note", { value: " " })]), images: {} });
    expect(summary.fields).toHaveLength(0);
    const notes = (await view(bytes))[0]!.annots.filter((a) => a.subtype === "Text");
    expect(notes).toHaveLength(1);
    expect((notes[0]!.contentsObj as { str: string }).str).toBe("Check this – ünïcode ✓");
    expect(notes[0]!.hasAppearance).toBe(true);
  });

  it("a drawing is a line on the page in its color", async () => {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const { bytes } = await exportProject({ source: null, project: project([blank], [el("ink", { points: [0, 0, 0.5, 1, 1, 0], color: "#dc2626", borderWidth: 3 })]), images: {} });
    const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
    const ops = await (await doc.getPage(1)).getOperatorList();
    expect(ops.fnArray).toContain(pdfjs.OPS.setStrokeRGBColor);
    expect(ops.fnArray).toContain(pdfjs.OPS.constructPath);
    await doc.loadingTask.destroy();
  });

  it("prints page numbers centred at the bottom", async () => {
    const { bytes } = await exportProject({ source: null, project: project([blank, { ...blank, id: "p2" }], [], { pageNumbers: { ...DEFAULT_NUMBERING, format: "n-of-total" } }), images: {} });
    const pages = await view(bytes);
    expect(pages.map((p) => p.text.map((t) => t.str).join(""))).toEqual(["1 of 2", "2 of 2"]);
    expect(pages[0]!.text[0]!.y).toBeCloseTo(792 - 28, 0);
  });
});

describe("combine files", () => {
  it("appends pages, keeps both forms fillable and renames a clashing field", async () => {
    const { bytes, result } = await combinePdfs(await formPdf("Name", "Ada"), [{ name: "b.pdf", kind: "pdf", bytes: await formPdf("Name", "Bob") }], ["Text 1"]);
    expect(result.firstNew).toBe(1);
    expect(result.renamed).toEqual([{ from: "Name", to: "Name 2" }]);
    expect(result.inspection.fields.map((f) => [f.name, f.value, f.widgets[0]!.page])).toEqual([["Name", "Ada", 0], ["Name 2", "Bob", 1]]);
    const filled = await PDFDocument.load(await fillPdf(bytes, { "Name 2": "Cleo" }, { flatten: false, style: null }));
    expect(filled.getForm().getTextField("Name 2").getText()).toBe("Cleo");
    expect(filled.getForm().getTextField("Name").getText()).toBe("Ada");
  });

  it("works with every field type, grouped field names and no open PDF, and survives export", async () => {
    const { bytes, result } = await combinePdfs(null, [{ name: "f.pdf", kind: "pdf", bytes: fixture("existing-form.pdf") }], []);
    const orig = await PDFDocument.load(fixture("existing-form.pdf"));
    const names = orig.getForm().getFields().map((f) => f.getName()).sort();
    expect(result.inspection.fields.map((f) => f.name).sort()).toEqual(names);
    expect(result.inspection.fields.every((f) => f.widgets.length > 0)).toBe(true);
    const pages: PageModel[] = result.inspection.pages.map((p, index) => ({ id: `p${index + 1}`, kind: "pdf", index, ...p }));
    const out = await exportProject({ source: bytes, project: project(pages, []), images: {} });
    expect(out.summary.fields.map((f) => f.name).sort()).toEqual(names);
  });

  it("renames grouped (dotted) fields by their group", async () => {
    const a = await formPdf("person.first", "A");
    const { result } = await combinePdfs(a, [{ name: "b.pdf", kind: "pdf", bytes: await formPdf("person.first", "B") }], []);
    expect(result.inspection.fields.map((f) => f.name)).toEqual(["person.first", "person 2.first"]);
  });

  it("turns a picture into a page", async () => {
    const { result } = await combinePdfs(fixture("alpha.pdf"), [{ name: "r.png", kind: "png", bytes: fixture("red.png") }], []);
    expect(result.inspection.pages.length).toBe(result.firstNew + 1);
  });

  it("fields still know their page after combining", async () => {
    const { bytes } = await combinePdfs(null, [{ name: "a", kind: "pdf", bytes: await formPdf("X", "") }], []);
    const d = await PDFDocument.load(bytes);
    const w = d.getForm().getTextField("X").acroField.getWidgets()[0]!;
    expect(w.P()?.toString()).toBe(d.getPages()[0]!.ref.toString());
  });

  it("explains a locked or damaged file by name", async () => {
    await expect(combinePdfs(null, [{ name: "bad.pdf", kind: "pdf", bytes: fixture("encrypted.pdf") }], [])).rejects.toThrow(/bad\.pdf.*password/);
    await expect(combinePdfs(null, [{ name: "bad.pdf", kind: "pdf", bytes: fixture("corrupt.pdf") }], [])).rejects.toThrow(/bad\.pdf/);
  });
});
