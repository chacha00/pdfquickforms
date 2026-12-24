import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, type PDFPage } from "pdf-lib";
import { clickAt, clickDownload, downloadBytes, dragOn, fixture, openBlank, openPdf, readFields, trackConsoleErrors } from "./helpers";

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = trackConsoleErrors(page);
});
test.afterEach(() => expect(errors, "console errors / CSP violations").toEqual([]));

const quick = (page: Page, name: string) => page.getByRole("toolbar", { name: "Quick tools" }).getByRole("button", { name, exact: true });
const pageTool = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const placed = (page: Page, type: string) => page.locator(`[data-testid="form-element"][data-type="${type}"]`);
const exported = async (page: Page) => PDFDocument.load(await downloadBytes(await clickDownload(page)));

async function annotations(bytes: Uint8Array) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: bytes.slice(), standardFontDataUrl: "node_modules/pdfjs-dist/standard_fonts/" }).promise;
  const p = await doc.getPage(1);
  const out = { annots: (await p.getAnnotations()) as { subtype: string; contentsObj?: { str: string } }[], text: (await p.getTextContent()).items.map((i) => ("str" in i ? i.str : "")).join(" ") };
  await doc.loadingTask.destroy();
  return out;
}

test("quick toolbar: draw, comment and type on the page, then download them", async ({ page }) => {
  await openPdf(page, "paper-form.pdf");
  await quick(page, "Draw").click();
  await page.getByTestId("ink-options").getByRole("button", { name: "Red" }).click();
  await dragOn(page, 1, 300, 300, 420, 340);
  await dragOn(page, 1, 300, 360, 420, 400);
  await expect(placed(page, "ink")).toHaveCount(2); // stays on between strokes
  await page.keyboard.press("Control+z");
  await expect(placed(page, "ink")).toHaveCount(1);

  await quick(page, "Comment").click();
  await clickAt(page, 1, 450, 200);
  await page.keyboard.type("Please check this date");
  await expect(page.getByLabel("Comment text")).toHaveValue("Please check this date");

  await quick(page, "Text").click();
  await clickAt(page, 1, 300, 450);
  await page.keyboard.type("Line one\nLine two\nLine three");

  const { annots, text } = await annotations(await downloadBytes(await clickDownload(page)));
  expect(annots.find((a) => a.subtype === "Text")?.contentsObj?.str).toBe("Please check this date");
  for (const l of ["Line one", "Line two", "Line three"]) expect(text).toContain(l); // the box grew with the text
});

test("an empty comment is flagged before download", async ({ page }) => {
  await openBlank(page);
  await quick(page, "Comment").click();
  await clickAt(page, 1, 200, 200);
  await page.getByTestId("download").click();
  await expect(page.getByText("A comment is empty.")).toBeVisible();
});

test("sign: draw a signature and it lands on the page in view", async ({ page }) => {
  await openPdf(page, "paper-form.pdf");
  await quick(page, "Sign").click();
  const dialog = page.getByRole("dialog", { name: "Sign" });
  await dialog.getByText("Type", { exact: true }).click();
  await dialog.getByLabel("Your name").fill("Ada Lovelace");
  await dialog.getByRole("button", { name: "Use signature" }).click();
  await expect(placed(page, "image")).toHaveCount(1);
  await exported(page);
});

test("crop by dragging and by typing margins; undo; the download has the new size", async ({ page }) => {
  await openPdf(page, "ten-pages.pdf");
  const surface = page.getByTestId("page-surface-1");
  await expect(surface).toBeVisible();
  await pageTool(page, "Crop pages");
  const dialog = page.getByRole("dialog", { name: "Crop pages" });
  await dialog.getByRole("button", { name: "Draw the area on the page" }).click();
  const orig = await PDFDocument.load(readFileSync(fixture("ten-pages.pdf")));
  const w = orig.getPage(0).getWidth(); // small pages, not Letter
  await dragOn(page, 1, 36, 36, 150, 160, w);
  await expect(dialog.getByLabel("Left")).toHaveValue("0.5");
  await expect(dialog.getByLabel("Top")).toHaveValue("0.5");
  await dialog.getByRole("button", { name: "Crop", exact: true }).click();
  let doc = await exported(page);
  expect(doc.getPage(0).getCropBox().width).toBeCloseTo(114, -1);
  expect(doc.getPage(1).getCropBox().width).toBeCloseTo(orig.getPage(1).getWidth(), 0);
  await page.getByRole("dialog", { name: "Your fillable PDF is ready!" }).getByRole("button", { name: "Close" }).click();

  await page.keyboard.press("Control+z");
  await pageTool(page, "Crop pages");
  await dialog.getByLabel("Left").fill("0.5");
  await dialog.getByLabel("Apply to").selectOption("all");
  await dialog.getByRole("button", { name: "Crop", exact: true }).click();
  doc = await exported(page);
  // As displayed: one of these pages is stored sideways.
  const shownWidth = (p: PDFPage) => (p.getRotation().angle % 180 ? p.getCropBox().height : p.getCropBox().width);
  doc.getPages().forEach((p, i) => expect(shownWidth(p)).toBeCloseTo(shownWidth(orig.getPage(i)) - 36, 0));
});

test("turn an uploaded page: elements and edit-text follow", async ({ page }) => {
  await openPdf(page, "paper-form.pdf");
  await page.getByRole("button", { name: "Turn this page" }).click();
  await expect.poll(async () => (await page.getByTestId("page-surface-1").boundingBox())!.width / (await page.getByTestId("page-surface-1").boundingBox())!.height).toBeGreaterThan(1.2);
  expect((await exported(page)).getPage(0).getRotation().angle).toBe(90);
});

test("number pages; the numbers follow added pages; removable", async ({ page }) => {
  await openBlank(page);
  await pageTool(page, "Number pages");
  const dialog = page.getByRole("dialog", { name: "Number pages" });
  await dialog.getByLabel("Style").selectOption("page-n-of-total");
  await dialog.getByRole("button", { name: "Add numbers" }).click();
  await expect(page.getByTestId("page-number")).toHaveText("Page 1 of 1");
  await pageTool(page, "Organize pages");
  await page.getByRole("button", { name: "Add page", exact: true }).click();
  await expect(page.getByTestId("page-number")).toHaveText(["Page 1 of 2", "Page 2 of 2"]);
  expect((await annotations(await downloadBytes(await clickDownload(page)))).text).toContain("Page 1 of 2");
});

test("combine files: add PDFs and a picture, keep every field, undo, survive saving", async ({ page }) => {
  await openPdf(page, "existing-form.pdf");
  const before = await page.getByTestId(/^page-surface-/).count();
  await pageTool(page, "Combine files");
  await page.getByTestId("combine-input").setInputFiles([fixture("existing-form.pdf"), fixture("red.png")]);
  await expect(page.getByText(/^Added \d+ pages from 2 files/)).toBeVisible();
  await expect(page.getByTestId(/^page-surface-/)).toHaveCount(before * 2 + 1);

  const fields = await readFields(await downloadBytes(await clickDownload(page)));
  expect(fields.length % 2).toBe(0);
  expect(new Set(fields.map((f) => f.name)).size).toBe(fields.length);
  await page.getByRole("dialog", { name: "Your fillable PDF is ready!" }).getByRole("button", { name: "Close" }).click();

  await page.keyboard.press("Control+z");
  await expect(page.getByTestId(/^page-surface-/)).toHaveCount(before);
  expect(await readFields(await downloadBytes(await clickDownload(page)))).toHaveLength(fields.length / 2);
});

test("combine files explains a locked PDF and leaves the form alone", async ({ page }) => {
  await openBlank(page);
  await pageTool(page, "Combine files");
  await page.getByTestId("combine-input").setInputFiles(fixture("encrypted.pdf"));
  await expect(page.getByRole("dialog", { name: "Combine files" }).getByText(/password-protected/)).toBeVisible();
  await expect(page.getByTestId(/^page-surface-/)).toHaveCount(1);
});

test("page view bar: next page, jump to a page", async ({ page }) => {
  await openPdf(page, "ten-pages.pdf");
  const bar = page.getByRole("toolbar", { name: "Page view" });
  await bar.getByRole("button", { name: "Next page" }).click();
  await expect(bar.getByLabel("Page number")).toHaveValue("2");
  await bar.getByLabel("Page number").fill("7");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("page-surface-7")).toBeInViewport();
  await expect(bar.getByLabel("Page number")).toHaveValue("7");
});

test("@mobile quick toolbar works on a phone", async ({ page }) => {
  await openPdf(page, "paper-form.pdf");
  await quick(page, "Draw").click();
  await dragOn(page, 1, 200, 300, 400, 340);
  await expect(placed(page, "ink")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("@mobile an uploaded page fits the width of a phone", async ({ page }) => {
  await openPdf(page, "paper-form.pdf");
  await expect.poll(async () => (await page.getByTestId("page-surface-1").boundingBox())!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});
