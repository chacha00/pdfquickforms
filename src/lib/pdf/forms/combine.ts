/**
 * Combine files: add the pages of other PDFs (or pictures) after the pages of the open one.
 * Original pages keep their positions in the file, so nothing already in the editor moves.
 * Form fields on the added pages stay fillable; names already taken get a number.
 */
import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFObjectCopier, PDFRef, PDFString } from "pdf-lib";
import { LIMITS } from "../../limits";
import { uniqueName } from "../../forms/model";
import { PdfError, imagesToPdf, loadPdf } from "../engine";
import { inspectPdf, type PdfInspection } from "./inspect";

export interface CombineFile {
  name: string;
  kind: "pdf" | "png" | "jpeg";
  bytes: Uint8Array;
}

export interface CombineResult {
  inspection: PdfInspection;
  /** Index of the first added page in the combined file. */
  firstNew: number;
  /** Fields renamed because the name was taken. */
  renamed: { from: string; to: string }[];
}

const T = PDFName.of("T");
const PARENT = PDFName.of("Parent");
const FONT = PDFName.of("Font");
const DA = PDFName.of("DA");

const partialName = (d: PDFDict) => d.lookupMaybe(T, PDFString, PDFHexString)?.decodeText();

export async function combinePdfs(source: Uint8Array | null, files: CombineFile[], reserved: string[]): Promise<{ bytes: Uint8Array; result: CombineResult }> {
  if (!files.length) throw new PdfError("invalid-input", "Choose at least one file to add.");
  const out = source ? await loadPdf(source) : await PDFDocument.create();
  const firstNew = source ? out.getPageCount() : 0;
  const form = out.getForm();
  if (form.hasXFA()) form.deleteXFA();
  const acro = form.acroForm;
  const used = new Set(reserved);
  for (const f of form.getFields()) used.add(f.getName()).add(f.getName().split(".")[0]!);
  const renamed: CombineResult["renamed"] = [];

  for (const file of files) {
    const bytes = file.kind === "pdf" ? file.bytes : await imagesToPdf([{ bytes: file.bytes, kind: file.kind, name: file.name }], { pageSize: "letter", orientation: "auto", margin: 36, scaling: "no-upscale" });
    const src = await loadPdf(bytes, `"${file.name}"`);
    if (out.getPageCount() + src.getPageCount() > LIMITS.maxPages) throw new PdfError("invalid-input", `A form can have up to ${LIMITS.maxPages} pages.`);
    const srcAcro = src.catalog.lookupMaybe(PDFName.of("AcroForm"), PDFDict);
    const seen = new Set<PDFDict>();

    for (const page of await out.copyPages(src, src.getPageIndices())) {
      out.addPage(page);
      const annots = page.node.Annots();
      if (!annots || !srcAcro) continue;
      for (let i = 0; i < annots.size(); i++) {
        const annot = annots.lookupMaybe(i, PDFDict);
        if (!annot || annot.lookup(PDFName.of("Subtype")) !== PDFName.of("Widget")) continue;
        annot.set(PDFName.of("P"), page.ref); // the copy pointed at a stray page
        let ref = annots.get(i);
        if (!(ref instanceof PDFRef)) {
          ref = out.context.register(annot);
          annots.set(i, ref);
        }
        // Climb to the field this widget belongs to and add that field to the form, once.
        let root = annot;
        for (let depth = 0; depth < 32; depth++) {
          const up = root.get(PARENT);
          const parent = root.lookupMaybe(PARENT, PDFDict);
          if (!(up instanceof PDFRef) || !parent) break;
          ref = up;
          root = parent;
        }
        if (seen.has(root)) continue;
        seen.add(root);
        const from = partialName(root) ?? "Field";
        const to = uniqueName(from, used);
        used.add(to);
        if (to !== from) {
          root.set(T, PDFHexString.fromText(to));
          renamed.push({ from, to });
        }
        const da = srcAcro.lookupMaybe(DA, PDFString, PDFHexString);
        if (da && !root.has(DA)) root.set(DA, PDFString.of(da.decodeText()));
        acro.addField(ref as PDFRef);
      }
    }
    if (seen.size) copyFieldFonts(src, srcAcro!, out, acro.dict);
  }

  const bytes = await out.save({ useObjectStreams: true, updateFieldAppearances: false });
  return { bytes, result: { inspection: await inspectPdf(bytes), firstNew, renamed } };
}

/** Fields name their fonts in the form's shared resources: bring over the ones we don't have. */
function copyFieldFonts(src: PDFDocument, from: PDFDict, out: PDFDocument, to: PDFDict): void {
  const fonts = from.lookupMaybe(PDFName.of("DR"), PDFDict)?.lookupMaybe(FONT, PDFDict);
  if (!fonts) return;
  const child = (d: PDFDict, key: PDFName) => {
    let c = d.lookupMaybe(key, PDFDict);
    if (!c) d.set(key, (c = out.context.obj({}) as PDFDict));
    return c;
  };
  const target = child(child(to, PDFName.of("DR")), FONT);
  const copier = PDFObjectCopier.for(src.context, out.context);
  for (const [key, value] of fonts.entries()) if (!target.has(key)) target.set(key, copier.copy(value));
}
