import { useState } from "react";
import { Crown, ImagePlus, Trash2 } from "lucide-react";
import { Button, inputClass } from "../../components/ui/primitives";
import { createElement, type El, type ProjectImage } from "../../lib/forms/model";
import { hasPro } from "../../lib/purchases";
import { pickImage } from "./pickImage";
import type { useEditor } from "./useEditor";

/** Pro "Your brand": a logo, business name and brand color, saved in this browser and added to forms in one click. */
export interface Brand {
  name: string;
  color: string;
  logo: { kind: "png" | "jpeg"; b64: string; width: number; height: number } | null;
}

const KEY = "pdfquick-forms:brand";
const MAX_LOGO_BYTES = 1_000_000; // keeps it well inside browser storage limits

export function loadBrand(): Brand {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Brand> | null;
    return { name: typeof v?.name === "string" ? v.name : "", color: /^#[0-9a-f]{6}$/i.test(v?.color ?? "") ? v!.color! : "#1d4ed8", logo: v?.logo ?? null };
  } catch {
    return { name: "", color: "#1d4ed8", logo: null };
  }
}

function saveBrand(b: Brand): string | null {
  try {
    localStorage.setItem(KEY, JSON.stringify(b));
    return null;
  } catch {
    return "Your browser didn't let us save this. It will work until you close the page.";
  }
}

const toB64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** Elements that put the brand in the top margin of every page (logo right, name left). */
export function brandElements(brand: Brand, pages: { id: string; width: number }[], logoId: string | null): El[] {
  const out: El[] = [];
  for (const p of pages) {
    if (brand.logo && logoId) {
      const maxW = 120;
      const maxH = 36;
      const k = Math.min(maxW / brand.logo.width, maxH / brand.logo.height);
      const w = Math.round(brand.logo.width * k);
      const h = Math.round(brand.logo.height * k);
      out.push({ ...createElement("image", p.id, { x: 0, y: 0 }, { elements: [] }), left: p.width - 36 - w, top: 12, width: w, height: h, imageId: logoId });
    }
    if (brand.name.trim()) {
      out.push({
        ...createElement("paragraph", p.id, { x: 0, y: 0 }, { elements: [] }),
        left: 36,
        top: 18,
        width: Math.min(300, p.width / 2),
        height: 18,
        value: brand.name.trim(),
        fontSize: 12,
        bold: true,
        color: brand.color,
        background: null,
        border: null,
      });
    }
  }
  return out;
}

export function BrandPanel({ api }: { api: ReturnType<typeof useEditor> }) {
  const [pro] = useState(() => hasPro());
  const [brand, setBrandState] = useState<Brand>(loadBrand);
  const [note, setNote] = useState<{ tone: "error" | "ok"; text: string } | null>(null);
  const [recolor, setRecolor] = useState(true);

  const setBrand = (b: Brand) => {
    setBrandState(b);
    const err = saveBrand(b);
    if (err) setNote({ tone: "error", text: err });
  };

  if (!pro) {
    return (
      <section aria-labelledby="brand-h" className="rounded-xl border border-dashed border-primary/40 bg-primary-soft/40 p-3" data-testid="brand-locked">
        <h3 id="brand-h" className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-strong">
          <Crown className="h-3.5 w-3.5 text-primary" aria-hidden /> Your brand · Pro
        </h3>
        <p className="mt-1 text-xs text-muted-strong">Put your logo, business name and brand color on every form in one click.</p>
        <a href="/premium" className="mt-2 inline-block text-xs font-semibold text-primary underline">
          Get Pro
        </a>
      </section>
    );
  }

  const apply = () => {
    const logoId = brand.logo ? api.addImage({ kind: brand.logo.kind, bytes: fromB64(brand.logo.b64), width: brand.logo.width, height: brand.logo.height } satisfies ProjectImage) : null;
    const els = brandElements(brand, api.doc.pages, logoId);
    if (!els.length && !recolor) return setNote({ tone: "error", text: "Add a logo or business name first." });
    api.applyBrand(els, recolor ? brand.color : null);
    setNote({ tone: "ok", text: `Added to ${api.doc.pages.length === 1 ? "the page" : `all ${api.doc.pages.length} pages`}. Undo takes it back.` });
  };

  return (
    <section aria-labelledby="brand-h" className="space-y-2 rounded-xl border border-line p-3" data-testid="brand-panel">
      <h3 id="brand-h" className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-strong">
        <Crown className="h-3.5 w-3.5 text-primary" aria-hidden /> Your brand
      </h3>
      <label className="block text-xs font-medium text-ink" htmlFor="brand-name">
        Business name
      </label>
      <input id="brand-name" className={`${inputClass} !h-9 !text-sm`} value={brand.name} onChange={(e) => setBrand({ ...brand, name: e.target.value })} />
      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-ink" htmlFor="brand-color">
          Brand color
        </label>
        <input id="brand-color" type="color" className="h-8 w-12 cursor-pointer rounded border border-line" value={brand.color} onChange={(e) => setBrand({ ...brand, color: e.target.value })} />
      </div>
      <div className="flex items-center gap-2">
        {brand.logo ? (
          <>
            <img src={`data:image/${brand.logo.kind};base64,${brand.logo.b64}`} alt="Your logo" className="h-9 max-w-[120px] rounded border border-line object-contain" />
            <Button size="sm" variant="ghost" onClick={() => setBrand({ ...brand, logo: null })} aria-label="Remove logo">
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          </>
        ) : null}
        <Button
          size="sm"
          variant="secondary"
          onClick={async () => {
            setNote(null);
            try {
              const img = await pickImage();
              if (!img) return;
              if (img.bytes.length > MAX_LOGO_BYTES) return setNote({ tone: "error", text: "Logos can be up to 1 MB. Try a smaller PNG or JPG." });
              setBrand({ ...brand, logo: { kind: img.kind, b64: toB64(img.bytes), width: img.width, height: img.height } });
            } catch (e) {
              setNote({ tone: "error", text: (e as Error).message });
            }
          }}
        >
          <ImagePlus className="h-4 w-4" aria-hidden /> {brand.logo ? "Change logo" : "Add logo"}
        </Button>
      </div>
      <label className="flex items-center gap-2 text-xs text-ink">
        <input type="checkbox" checked={recolor} onChange={(e) => setRecolor(e.target.checked)} /> Color headings with my brand color
      </label>
      <Button size="sm" className="w-full" onClick={apply} data-testid="brand-apply">
        Add to every page
      </Button>
      {note && (
        <p role={note.tone === "error" ? "alert" : "status"} className={`text-xs ${note.tone === "error" ? "text-error" : "text-success"}`}>
          {note.text}
        </p>
      )}
      <p className="text-xs text-muted-strong">Saved in this browser only. Your logo never leaves your device.</p>
    </section>
  );
}
