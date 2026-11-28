import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import AxeBuilder from "@axe-core/playwright";
import data from "../../src/content/site.json" with { type: "json" };
import { clickDownload, downloadBytes, fixture, openBlank, place, readFields } from "./helpers";

const indexable = [...Object.keys(data.pages), ...data.landings.map((l) => l.path), ...data.guides.map((g) => `/guides/${g.slug}`)];

test.describe("SEO", () => {
  for (const path of indexable) {
    test(`${path} is prerendered with unique metadata`, async ({ request }) => {
      const html = await (await request.get(path)).text();
      expect(html).toMatch(/<title>[^<]{20,}<\/title>/);
      expect(html).toContain(`<link rel="canonical" href="https://pdfquickforms.com${path}" />`);
      expect(html).toMatch(/<meta name="description" content="[^"]{40,}"/);
      expect(html).toMatch(/<h1>[^<]+<\/h1>/);
    });
  }

  test("titles and descriptions are unique; required landing pages exist", async ({ request }) => {
    const titles = new Set<string>();
    for (const p of indexable) {
      const t = /<title>([^<]+)<\/title>/.exec(await (await request.get(p)).text())![1]!;
      expect(titles.has(t), `duplicate title ${t}`).toBe(false);
      titles.add(t);
    }
    for (const required of ["/make-pdf-fillable", "/create-fillable-pdf", "/fill-pdf-online", "/add-text-fields-to-pdf", "/add-checkboxes-to-pdf", "/add-signature-to-pdf", "/pdf-form-builder", "/free-pdf-templates"]) {
      expect(indexable).toContain(required);
    }
  });

  test("sitemap and robots; editor is noindex", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    for (const p of indexable) expect(xml).toContain(`<loc>https://pdfquickforms.com${p}</loc>`);
    expect(xml).not.toContain("/editor");
    expect(await (await request.get("/robots.txt")).text()).toContain("Sitemap: https://pdfquickforms.com/sitemap.xml");
    expect(await (await request.get("/editor")).text()).toContain('<meta name="robots" content="noindex" />');
  });
});

test.describe("advertising rules", () => {
  test("labeled placeholders appear only on allowed pages; never in editor or filler", async ({ page }) => {
    for (const path of ["/free-pdf-templates", "/guides", `/guides/${data.guides[0]!.slug}`]) {
      await page.goto(path);
      await expect(page.getByTestId("ad-placeholder").first(), path).toBeVisible();
      await expect(page.getByTestId("ad-placeholder").first()).toContainText("Advertisement");
    }
    for (const path of ["/", "/make-pdf-fillable", "/purchases"]) {
      await page.goto(path);
      await expect(page.getByRole("heading").first()).toBeVisible();
      await expect(page.getByTestId("ad-placeholder"), path).toHaveCount(0);
    }
    await openBlank(page);
    await place(page, "Text field", 1, 100, 100);
    await expect(page.getByTestId("ad-placeholder")).toHaveCount(0);
    await page.goto("/fill-pdf-online");
    await page.getByTestId("file-input").setInputFiles(fixture("existing-form.pdf"));
    await expect(page).toHaveURL(/\/fill$/);
    await expect(page.getByTestId("ad-placeholder")).toHaveCount(0);
  });

  test("no consent banner and no ad network requests when ads aren't configured", async ({ page }) => {
    const third: string[] = [];
    page.on("request", (r) => !r.url().startsWith("http://localhost") && !/^(blob|data):/.test(r.url()) && third.push(r.url()));
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Advertising consent" })).toHaveCount(0);
    await openBlank(page);
    await place(page, "Checkbox", 1, 100, 100);
    await downloadBytes(await clickDownload(page));
    expect(third).toEqual([]);
  });
});

test.describe("document pages run no third-party code", () => {
  const documentPages = [...data.documentPages, ...data.landings.map((l) => l.path)];

  for (const path of documentPages) {
    test(`${path}: strict CSP, only same-origin requests and scripts`, async ({ page }) => {
      const outside: string[] = [];
      page.on("request", (r) => !r.url().startsWith("http://localhost") && !/^(blob|data):/.test(r.url()) && outside.push(r.url()));
      const res = await page.goto(path);
      const csp = res!.headers()["content-security-policy"] ?? "";
      // At least one of the (comma-joined) policies must be the strict one.
      expect(csp.split(",").some((p) => /script-src 'self' 'wasm-unsafe-eval';/.test(p) && /connect-src 'self';/.test(p) && /frame-src 'self';/.test(p)), csp).toBe(true);
      await page.waitForLoadState("networkidle");
      const foreignScripts = await page.$$eval("script[src]", (els) => els.map((e) => (e as HTMLScriptElement).src).filter((s) => !s.startsWith(location.origin)));
      expect(foreignScripts).toEqual([]);
      expect(await page.evaluate(() => "adsbygoogle" in window)).toBe(false);
      expect(outside).toEqual([]);
    });
  }

  test("content pages may run ads, so moving to a document page is a full page load", async ({ page }) => {
    await page.goto("/guides");
    await page.evaluate(() => ((window as unknown as { __mark: number }).__mark = 1));
    await Promise.all([page.waitForEvent("load"), page.getByRole("contentinfo").getByRole("link", { name: "Make a PDF fillable" }).click()]);
    await expect(page).toHaveURL(/\/make-pdf-fillable$/);
    await expect(page.getByTestId("file-input")).toBeAttached();
    expect(await page.evaluate(() => (window as unknown as { __mark?: number }).__mark)).toBeUndefined();

    // ...and the same the other way.
    await page.evaluate(() => ((window as unknown as { __mark: number }).__mark = 2));
    await Promise.all([page.waitForEvent("load"), page.getByRole("contentinfo").getByRole("link", { name: "Guides" }).click()]);
    await expect(page).toHaveURL(/\/guides$/);
    expect(await page.evaluate(() => (window as unknown as { __mark?: number }).__mark)).toBeUndefined();
  });

  test("moving between document pages stays in the app (no reload needed)", async ({ page }) => {
    await page.goto("/make-pdf-fillable");
    await page.evaluate(() => ((window as unknown as { __mark: number }).__mark = 3));
    await page.getByRole("contentinfo").getByRole("link", { name: "PDF form builder" }).click();
    await expect(page).toHaveURL(/\/pdf-form-builder$/);
    expect(await page.evaluate(() => (window as unknown as { __mark?: number }).__mark)).toBe(3);
  });

  test("the Security & HIPAA page is linked from the footer and the start panel", async ({ page }) => {
    await page.goto("/make-pdf-fillable");
    await expect(page.getByTestId("no-local-save").getByRole("link", { name: "Security & HIPAA" })).toBeVisible();
    await page.getByRole("contentinfo").getByRole("link", { name: "Security & HIPAA" }).click();
    await expect(page).toHaveURL(/\/security$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Security & HIPAA");
    await expect(page.getByText("No Business Associate Agreement is needed.")).toBeVisible();
  });
});

test.describe("privacy and security", () => {
  test("no document is sent anywhere: no non-GET requests during edit, export and fill", async ({ page }) => {
    const posts: string[] = [];
    page.on("request", (r) => r.method() !== "GET" && posts.push(`${r.method()} ${r.url()}`));
    await page.goto("/make-pdf-fillable");
    await page.getByLabel("Suggest fields automatically (Auto-detect, free)").check();
    await page.getByTestId("file-input").setInputFiles(fixture("paper-form.pdf"));
    await expect(page.getByText(/Found \d+ possible fields/)).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: "Accept all" }).click();
    await downloadBytes(await clickDownload(page));
    expect(posts).toEqual([]);
  });

  test("security headers are served", async ({ request }) => {
    const h = (await request.get("/")).headers();
    expect(h["content-security-policy"]).toContain("default-src 'self'");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-content-type-options"]).toBe("nosniff");
  });

  test("there is no subscription anywhere", async ({ request }) => {
    for (const p of indexable) {
      const html = (await (await request.get(p)).text()).toLowerCase();
      expect(html, p).not.toMatch(/\/month|per month|subscribe now|monthly plan|free trial/);
    }
  });
});

test("premium page works without a payment backend: price shown, buying disabled honestly", async ({ page }) => {
  await page.goto("/premium");
  await expect(page.getByRole("region", { name: "Small Business Forms Pack" }).getByTestId("price")).toHaveText("$4.99");
  await expect(page.getByTestId("buy-pack-small-business")).toBeDisabled();
  await expect(page.getByTestId("buy-pack-small-business")).toHaveText(/aren't available yet/);
  await expect(page.getByText("one-time purchase")).toBeVisible();
});

test.describe("fill tool", () => {
  test("flattened download removes the fields; non-fillable PDFs offer the editor", async ({ page }) => {
    await page.goto("/fill-pdf-online");
    await page.getByTestId("file-input").setInputFiles(fixture("existing-form.pdf"));
    await page.getByRole("textbox", { name: "Existing name" }).fill("Final");
    await page.getByText("Flattened (final)").click();
    const bytes = await downloadBytes(await clickDownload(page));
    expect(await readFields(bytes)).toEqual([]);

    await page.goto("/fill-pdf-online");
    await page.getByTestId("file-input").setInputFiles(fixture("alpha.pdf"));
    await expect(page.getByText("This PDF has no fillable fields")).toBeVisible();
    await page.getByRole("button", { name: "Make this PDF fillable" }).click();
    await expect(page).toHaveURL(/\/editor$/);
    await expect(page.getByTestId("page-surface-1")).toBeVisible();
  });
});

test.describe("accessibility (axe, WCAG 2.2 AA)", () => {
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
  const fmt = (v: { id: string; nodes: { target: unknown[] }[] }[]) => v.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  for (const path of ["/", "/make-pdf-fillable", "/create-fillable-pdf", "/fill-pdf-online", "/free-pdf-templates", `/guides/${data.guides[0]!.slug}`, "/privacy", "/status", "/premium", "/purchases"]) {
    test(`${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(fmt((await new AxeBuilder({ page }).withTags(tags).analyze()).violations)).toEqual([]);
    });
  }

  test("editor with every field type", async ({ page }) => {
    await openBlank(page);
    for (const [t, y] of [["Text field", 80], ["Checkbox", 120], ["Radio button", 160], ["Dropdown", 200], ["List box", 240], ["Date", 300], ["Signature area", 360], ["Heading", 420]] as const) {
      await place(page, t, 1, 100, y);
    }
    expect(fmt((await new AxeBuilder({ page }).withTags(tags).analyze()).violations)).toEqual([]);
    await page.getByRole("button", { name: "Preview" }).click();
    await page.waitForTimeout(400); // let the button colour transition finish before measuring contrast
    expect(fmt((await new AxeBuilder({ page }).withTags(tags).analyze()).violations)).toEqual([]);
  });

  test("fill tool", async ({ page }) => {
    await page.goto("/fill-pdf-online");
    await page.getByTestId("file-input").setInputFiles(fixture("existing-form.pdf"));
    await expect(page.getByRole("textbox", { name: "Existing name" })).toBeVisible();
    expect(fmt((await new AxeBuilder({ page }).withTags(tags).analyze()).violations)).toEqual([]);
  });
});

test("fill tool: pick your own font and color, download keeps it, print opens the finished PDF", async ({ page, context }) => {
  await page.goto("/fill-pdf-online");
  await page.getByTestId("file-input").setInputFiles(fixture("existing-form.pdf"));
  const box = page.getByRole("textbox", { name: "Existing name" });
  await box.fill("Grace Hopper");
  const bar = page.getByTestId("answer-style");
  await bar.getByLabel("Font").selectOption("dancing-script");
  await expect(bar.getByLabel("Italic")).toBeDisabled();
  await bar.getByLabel("Size").selectOption("14");
  await page.getByRole("button", { name: "Answer color #1d4ed8" }).click();
  await expect(box).toHaveCSS("color", "rgb(29, 78, 216)");
  expect(await box.evaluate((n) => getComputedStyle(n).fontFamily)).toContain("PDFQ Dancing Script");

  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download").click()]);
  const doc = await PDFDocument.load(await readFile((await dl.path())!));
  const field = doc.getForm().getTextField("Existing name");
  expect(field.getText()).toBe("Grace Hopper");
  const das = [field.acroField.getDefaultAppearance(), ...field.acroField.getWidgets().map((w) => w.getDefaultAppearance())].join(" ");
  expect(das).toMatch(/DancingScript[^ ]* 14 Tf/);
  expect(das).toMatch(/0\.1137 0\.3059 0\.8471 rg/);

  // Remembered for next time.
  await page.reload();
  await page.getByTestId("file-input").setInputFiles(fixture("existing-form.pdf"));
  await expect(page.getByTestId("answer-style").getByLabel("Font")).toHaveValue("dancing-script");

  // The finished PDF goes to a new tab. Headless Chromium has no PDF viewer, so there it arrives as a download in that tab.
  const popupPromise = context.waitForEvent("page");
  await page.getByTestId("print").click();
  const popup = await popupPromise;
  const outcome = await Promise.race([
    popup.waitForEvent("download").then(async (d) => (await PDFDocument.load(await readFile((await d.path())!))).getForm().getFields().length),
    expect.poll(() => popup.url(), { timeout: 15_000 }).toMatch(/^blob:/).then(() => 0),
  ]);
  expect(outcome).toBe(0); // printed copy is flattened: no fields left
  await expect(page.getByText("opened in a new tab")).toBeVisible();
  await popup.close();
});

test("fill tool: undo and redo answers and the answer style", async ({ page }) => {
  await page.goto("/fill-pdf-online");
  await page.getByTestId("file-input").setInputFiles(fixture("existing-form.pdf"));
  const box = page.getByRole("textbox", { name: "Existing name" });
  const agree = page.getByRole("checkbox", { name: "Existing agree" });
  const undoBtn = page.getByTestId("fill-undo");
  const redoBtn = page.getByTestId("fill-redo");
  await expect(undoBtn).toBeDisabled();
  const before = await box.inputValue();

  await box.fill("Ada Lovelace");
  await agree.click();
  const wasChecked = await agree.isChecked();
  const font = page.getByTestId("answer-style").getByLabel("Font");
  const fontBefore = await font.inputValue();
  await font.selectOption("courier");

  // Button undoes the font, then the checkbox.
  await undoBtn.click();
  await expect(font).toHaveValue(fontBefore);
  await undoBtn.click();
  await expect(agree).toBeChecked({ checked: !wasChecked });
  await expect(box).toHaveValue("Ada Lovelace");
  // Ctrl+Z undoes the typing as one step, even with the cursor in the box.
  await box.focus();
  await page.keyboard.press("Control+z");
  await expect(box).toHaveValue(before);
  await expect(undoBtn).toBeDisabled();

  // Redo brings it all back.
  await redoBtn.click();
  await expect(box).toHaveValue("Ada Lovelace");
  await page.keyboard.press("Control+Shift+z");
  await expect(agree).toBeChecked({ checked: wasChecked });
  await redoBtn.click();
  await expect(font).toHaveValue("courier");
  await expect(redoBtn).toBeDisabled();

  const fields = await readFields(await downloadBytes(await clickDownload(page)));
  expect(fields.find((f) => f.name === "Existing name")?.value).toBe("Ada Lovelace");
});

test.describe("mobile @mobile", () => {
  for (const path of ["/", "/make-pdf-fillable", "/free-pdf-templates", "/status"]) {
    test(`${path} has no horizontal overflow @mobile`, async ({ page }) => {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    });
  }

  test("build and download a form on a phone @mobile", async ({ page }) => {
    await page.goto("/create-fillable-pdf");
    await page.getByRole("button", { name: "Start with a blank page" }).click();
    await page.getByRole("navigation", { name: "Editor actions" }).getByRole("button", { name: "Add" }).click();
    await page.getByRole("dialog", { name: "Add elements" }).getByRole("button", { name: "Text field", exact: true }).click();
    const s = page.getByTestId("page-surface-1");
    await s.click({ position: { x: 60, y: 80 } });
    await page.keyboard.type("Phone user");
    await page.getByRole("navigation", { name: "Editor actions" }).getByRole("button", { name: "Properties" }).click();
    await expect(page.getByRole("dialog", { name: "Properties" }).getByLabel("Field name")).toHaveValue("Text 1");
    await page.getByRole("button", { name: "Close panel" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const fields = await readFields(await downloadBytes(await clickDownload(page)));
    expect(fields.map((f) => [f.name, f.value])).toEqual([["Text 1", "Phone user"]]);
  });

  test("fill a PDF on a phone @mobile", async ({ page }) => {
    await page.goto("/fill-pdf-online");
    await page.getByTestId("file-input").setInputFiles(fixture("existing-form.pdf"));
    await page.getByRole("textbox", { name: "Existing name" }).fill("Mobile");
    await page.getByRole("checkbox", { name: "Existing agree" }).click();
    const fields = await readFields(await downloadBytes(await clickDownload(page)));
    expect(fields.map((f) => f.value)).toEqual(["Mobile", true]);
  });
});
