import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import JSZip from "jszip";
import { PDFDocument, PDFDict, PDFName } from "pdf-lib";
import { clickDownload, downloadBytes, fixture, openBlank, readFields } from "./helpers";

const PRO_LICENSE = {
  key: "PQF-TESTA-TESTB-TESTC-TESTD",
  productId: "pro-lifetime",
  productName: "PDFQuick Forms Pro",
  packId: null,
  pro: true,
  packs: ["small-business", "landlord", "contractor", "health-intake", "events-schools"],
  addedAt: 0,
};

async function asPro(page: Page) {
  await page.addInitScript((lic) => localStorage.setItem("pdfquick-forms:licenses", JSON.stringify([lic])), PRO_LICENSE);
}

test("premium page: Pro card at $29 and all five packs", async ({ page }) => {
  await page.goto("/premium");
  const pro = page.getByTestId("pro-card");
  await expect(pro.getByRole("heading", { name: "PDFQuick Forms Pro" })).toBeVisible();
  await expect(pro.getByTestId("price")).toHaveText("$29.00");
  await expect(pro.getByText("The packs alone are $24.95")).toBeVisible();
  for (const name of ["Small Business Forms Pack", "Landlord & Rental Pack", "Contractor & Trades Pack", "Health & Wellness Intake Pack", "Events & Schools Pack"]) {
    await expect(page.getByRole("heading", { name, level: 3 })).toBeVisible();
  }
  await expect(page.getByTestId("buy-pro-lifetime")).toBeDisabled(); // no payments API in this test build
});

test("without Pro, batch fill and Your brand show what Pro adds", async ({ page }) => {
  await page.goto("/fill-pdf-online");
  await page.getByTestId("file-input").setInputFiles(fixture("existing-form.pdf"));
  await expect(page.getByTestId("batch-locked")).toContainText("Batch fill");
  await expect(page.getByTestId("batch-panel")).toHaveCount(0);
  await openBlank(page);
  await expect(page.getByTestId("brand-locked")).toBeVisible();
  await expect(page.getByTestId("brand-panel")).toHaveCount(0);
});

test("Pro: purchases page offers every pack", async ({ page }) => {
  await asPro(page);
  await page.goto("/purchases");
  await expect(page.getByText("Pro is on in this browser")).toBeVisible();
  for (const id of PRO_LICENSE.packs) await expect(page.getByTestId(`open-${id}`)).toBeVisible();
});

test("Pro batch fill: template CSV, then one filled PDF per row in a zip", async ({ page }) => {
  await asPro(page);
  await page.goto("/fill-pdf-online");
  await page.getByTestId("file-input").setInputFiles(fixture("existing-form.pdf"));
  const panel = page.getByTestId("batch-panel");
  await expect(panel).toBeVisible();

  const tpl = await clickDownload(page, "batch-template");
  expect(tpl.suggestedFilename()).toBe("existing-form-batch-template.csv");
  const header = (await readFile((await tpl.path())!, "utf8")).replace(/^﻿/, "").split(/\r?\n/)[0]!;
  expect(header.split(",")).toEqual(expect.arrayContaining(["File name", "Existing name", "Existing agree"]));

  const csv = "File name,Existing name,Existing agree,Not a field\nada,Ada Lovelace,yes,x\n,Grace Hopper,no,y\n";
  await page.getByTestId("batch-file").setInputFiles({ name: "people.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(panel.getByText("2 rows ready")).toBeVisible();
  await expect(panel.getByText("Ignored columns that don't match a field: Not a field")).toBeVisible();

  const zipDl = await clickDownload(page, "batch-run");
  expect(zipDl.suggestedFilename()).toBe("existing-form-batch-2.zip");
  const zip = await JSZip.loadAsync(await downloadBytes(zipDl));
  const names = Object.keys(zip.files).sort();
  expect(names).toEqual(["ada.pdf", "existing-form-2.pdf"]);
  const ada = await readFields(await zip.file("ada.pdf")!.async("uint8array"));
  expect(ada.find((f) => f.name === "Existing name")?.value).toBe("Ada Lovelace");
  expect(ada.find((f) => f.name === "Existing agree")?.value).toBe(true);
  const grace = await readFields(await zip.file("existing-form-2.pdf")!.async("uint8array"));
  expect(grace.find((f) => f.name === "Existing name")?.value).toBe("Grace Hopper");
  expect(grace.find((f) => f.name === "Existing agree")?.value).toBe(false);
  await expect(panel.getByText("Downloaded existing-form-batch-2.zip with 2 filled PDFs")).toBeVisible();
});

test("Pro brand: logo and business name on every page, one undo step, in the exported PDF", async ({ page }) => {
  await asPro(page);
  await openBlank(page);
  const panel = page.getByTestId("brand-panel");
  await panel.getByLabel("Business name").fill("Acme Plumbing");
  const chooser = page.waitForEvent("filechooser");
  await panel.getByRole("button", { name: "Add logo" }).click();
  await (await chooser).setFiles(fixture("red.png"));
  await expect(panel.getByRole("img", { name: "Your logo" })).toBeVisible();

  const before = await page.getByTestId("form-element").count();
  await page.getByTestId("brand-apply").click();
  await expect(page.getByTestId("form-element")).toHaveCount(before + 2);
  await expect(panel.getByText("Added to the page")).toBeVisible();

  // Saved for next time.
  await page.goto("/");
  await openBlank(page);
  await expect(page.getByTestId("brand-panel").getByLabel("Business name")).toHaveValue("Acme Plumbing");
  await page.getByTestId("brand-apply").click();
  await expect(page.getByTestId("form-element")).toHaveCount(before + 2);
  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("form-element")).toHaveCount(before);
  await page.keyboard.press("Control+Shift+z");
  await expect(page.getByTestId("form-element")).toHaveCount(before + 2);

  const doc = await PDFDocument.load(await downloadBytes(await clickDownload(page)));
  const xobjects = doc.getPages()[0]!.node.Resources()?.lookup(PDFName.of("XObject"), PDFDict);
  expect(xobjects?.keys().length ?? 0).toBeGreaterThan(0);
});
