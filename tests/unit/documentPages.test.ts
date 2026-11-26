import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import data from "../../src/content/site.json";
import { DOCUMENT_PAGES, isDocumentPage } from "../../src/lib/pageKind";

describe("document pages (no third-party code)", () => {
  it("covers home, editor, filler, purchases and every tool landing page", () => {
    for (const p of ["/", "/editor", "/fill", "/purchases", ...data.landings.map((l) => l.path)]) expect(isDocumentPage(p), p).toBe(true);
    expect(isDocumentPage("/editor/")).toBe(true);
  });

  it("treats informational pages as content pages", () => {
    for (const p of ["/guides", `/guides/${data.guides[0]!.slug}`, "/free-pdf-templates", "/privacy", "/security", "/premium", "/thank-you", "/nope"]) {
      expect(isDocumentPage(p), p).toBe(false);
    }
  });

  it("every page that renders the start panel (a file picker) is a document page", () => {
    // Landing pages render <StartPanel>; so do the home page and the editor's re-open screen.
    const sources = { "/": "src/routes/Home.tsx", "/editor": "src/App.tsx" } as const;
    for (const [path, file] of Object.entries(sources)) {
      expect(readFileSync(file, "utf8")).toContain("<StartPanel");
      expect(isDocumentPage(path)).toBe(true);
    }
    expect(readFileSync("src/routes/Landing.tsx", "utf8")).toContain("<StartPanel");
    for (const l of data.landings) expect(DOCUMENT_PAGES).toContain(l.path);
  });

  it("no page outside the document list renders a file picker or hands a document to the editor in memory", () => {
    for (const file of ["src/routes/Templates.tsx", "src/routes/Guides.tsx", "src/routes/Legal.tsx", "src/routes/Status.tsx"]) {
      const src = readFileSync(file, "utf8");
      expect(src, file).not.toMatch(/StartPanel|FileDropzone|type="file"|setEditorStart|setFillStart/);
    }
  });

  it("ad slots are only placed on content pages", () => {
    for (const file of ["src/routes/Home.tsx", "src/routes/Landing.tsx", "src/App.tsx", "src/features/editor/Editor.tsx", "src/features/fill/FillTool.tsx"]) {
      expect(readFileSync(file, "utf8"), file).not.toContain("<AdSlot");
    }
  });
});

describe("“Don't save anything on this device”", () => {
  const store = new Map<string, string>();
  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
  });

  it("is refused by the storage layer, not just hidden in the UI", async () => {
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
    const { setNoLocalSave, isNoLocalSave } = await import("../../src/lib/storage/privateMode");
    const { saveProject } = await import("../../src/lib/storage/projects");
    setNoLocalSave(true);
    expect(isNoLocalSave()).toBe(true);
    await expect(saveProject({ id: "x", name: "x", updatedAt: 0, project: { name: "x", pages: [], elements: [] } as never, source: null, sourceName: null, images: {} })).rejects.toThrow(
      /Saving is turned off/,
    );
    setNoLocalSave(false);
    expect(isNoLocalSave()).toBe(false);
  });
});
