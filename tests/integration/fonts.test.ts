import { describe, expect, it } from "vitest";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFTextField, decodePDFRawStream } from "pdf-lib";
import { exportProject } from "../../src/lib/pdf/forms/exportProject";
import { fillPdf } from "../../src/lib/pdf/forms/inspect";
import { EMBEDDED_FONTS, STANDARD_FONTS, fieldFont } from "../../src/lib/forms/fonts";
import type { El, Project } from "../../src/lib/forms/model";

const el = (type: El["type"], extra: Partial<El>): El => ({ id: Math.random().toString(36), type, pageId: "p1", left: 72, top: 72, width: 300, height: 30, fontSize: 14, color: "#000000", ...extra });
const project = (elements: El[]): Project => ({ version: 1, id: "t", name: "Fonts", pages: [{ id: "p1", kind: "blank", width: 612, height: 792 }], elements, existingValues: {} });

/** Base font names of every font resource used on page 1. */
async function pageFonts(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes);
  const fonts = doc.getPage(0).node.Resources()?.lookupMaybe(PDFName.of("Font"), PDFDict);
  if (!fonts) return [];
  return fonts.keys().map((k) => String(fonts.lookup(k, PDFDict).get(PDFName.of("BaseFont"))));
}

describe("fonts and colors", () => {
  it("embeds every bundled font, in every weight and style, for headings and paragraphs", async () => {
    const elements: El[] = [];
    let top = 20;
    for (const f of EMBEDDED_FONTS) {
      for (const bold of [false, true]) {
        for (const italic of f.hasItalic ? [false, true] : [false]) {
          elements.push(el(bold ? "heading" : "paragraph", { font: f.id, bold, italic, value: `${f.label} ${bold ? "bold" : ""} ${italic ? "italic" : ""} café 123`, top, height: 22 }));
          top += 24;
        }
      }
    }
    const { bytes } = await exportProject({ project: project(elements), source: null, images: {} });
    const names = (await pageFonts(bytes)).join(" ");
    for (const f of EMBEDDED_FONTS) expect(names, f.label).toMatch(new RegExp(f.label.replace(/\s/g, ""), "i"));
  }, 30_000);

  it("uses the standard bold/italic variants and the chosen color", async () => {
    const { bytes } = await exportProject({
      project: project([
        el("heading", { font: "times", bold: true, italic: true, value: "Title", color: "#b91c1c" }),
        el("paragraph", { font: "courier", italic: true, value: "Note", top: 120 }),
      ]),
      source: null,
      images: {},
    });
    const names = (await pageFonts(bytes)).join(" ");
    expect(names).toContain("Times-BoldItalic");
    expect(names).toContain("Courier-Oblique");
    const doc = await PDFDocument.load(bytes);
    const c = doc.getPage(0).node.Contents()!;
    const streams = c instanceof PDFArray ? c.asArray().map((r) => doc.context.lookup(r)) : [c];
    const raw = streams.map((st) => new TextDecoder().decode(decodePDFRawStream(st as PDFRawStream).decode())).join(" ");
    // 0.7255 0.1098 0.1098 rg = #b91c1c
    expect(raw).toMatch(/0\.7254\d* 0\.1098\d* 0\.1098\d* rg/);
  });

  it("fillable fields fall back to a standard font so every reader can redraw typed text", async () => {
    expect(fieldFont("lora")).toBe("times");
    expect(fieldFont("roboto")).toBe("helvetica");
    for (const f of STANDARD_FONTS) expect(fieldFont(f.id)).toBe(f.id);
    const { bytes } = await exportProject({ project: project([el("text", { name: "Name", font: "lora", bold: true, value: "Ada", color: "#1d4ed8" })]), source: null, images: {} });
    const doc = await PDFDocument.load(bytes);
    const field = doc.getForm().getField("Name") as PDFTextField;
    const da = String(field.acroField.getDefaultAppearance());
    expect(da).toMatch(/Tf/);
    expect(da).toMatch(/0\.1137\d* 0\.3058\d* 0\.8470\d* rg/);
    expect(da).toMatch(/Times-Bold/);
    expect(da).not.toMatch(/Lora/i);
  });
});

describe("the person filling a form picks the font and color of their answers", () => {
  async function form() {
    const { bytes } = await exportProject({
      project: project([
        el("text", { name: "Name", top: 72, width: 250, height: 22 }),
        el("dropdown", { name: "Pick", top: 110, width: 150, height: 22, options: ["Alpha", "Beta"] }),
        el("checkbox", { name: "Agree", top: 150, width: 14, height: 14 }),
        el("text", { name: "Locked", top: 190, readOnly: true, value: "Fixed" }),
      ]),
      source: null,
      images: {},
    });
    return bytes;
  }
  const style = { font: "lora" as const, bold: true, italic: false, color: "#b91c1c", size: 14 };

  it("editable copy: answers are drawn in the chosen font, color and size; read-only fields keep their look", async () => {
    const out = await fillPdf(await form(), { Name: "Grace Hopper", Pick: "Beta", Agree: true }, { flatten: false, style });
    const doc = await PDFDocument.load(out);
    const name = doc.getForm().getTextField("Name");
    expect(name.getText()).toBe("Grace Hopper");
    const das = [name.acroField.getDefaultAppearance(), ...name.acroField.getWidgets().map((w) => w.getDefaultAppearance())].filter(Boolean).join(" | ");
    expect(das).toMatch(/0\.7255 0\.1098 0\.1098 rg/);
    expect(das).toMatch(/Lora-Bold[^ ]* 14 Tf/);
    expect(String(doc.getForm().getTextField("Locked").acroField.getDefaultAppearance())).not.toMatch(/Lora/);
  });

  it("flattened copy (for printing) keeps the chosen font on the page", async () => {
    const out = await fillPdf(await form(), { Name: "Grace Hopper" }, { flatten: true, style });
    const doc = await PDFDocument.load(out);
    expect(doc.getForm().getFields()).toHaveLength(0);
    const xobjects = doc.getPage(0).node.Resources()!.lookup(PDFName.of("XObject"), PDFDict);
    const fontNames: string[] = [];
    for (const k of xobjects.keys()) {
      const res = (xobjects.lookup(k) as unknown as { dict: PDFDict }).dict.lookupMaybe(PDFName.of("Resources"), PDFDict);
      const fonts = res?.lookupMaybe(PDFName.of("Font"), PDFDict);
      fonts?.keys().forEach((f) => fontNames.push(String(fonts.lookup(f, PDFDict).get(PDFName.of("BaseFont")))));
    }
    expect(fontNames.join(" ")).toMatch(/Lora-Bold/);
  });

  it("rejects answers the chosen font can't show, with a clear message", async () => {
    await expect(fillPdf(await form(), { Name: "東京" }, { flatten: false, style })).rejects.toThrow(/character/);
  });
});
