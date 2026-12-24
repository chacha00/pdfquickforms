import { useState } from "react";
import { Crop, Files, FileUp, Hash, LayoutList, Loader2, type LucideIcon } from "lucide-react";
import { Alert, Button, inputClass } from "../../components/ui/primitives";
import { Modal } from "../../components/ui/Modal";
import { LIMITS } from "../../lib/limits";
import { pluralize } from "../../lib/format";
import { MIN_CROP } from "../../lib/forms/pageView";
import { DEFAULT_NUMBERING, pageNumberText, type NumberFormat, type NumberPosition, type PageNumbering } from "../../lib/forms/pageNumbers";
import { validateFiles } from "../../lib/validation/validateFiles";
import type { EditorApi, Margins } from "./useEditor";

export type PageDialog = { kind: "crop"; page: number; margins?: Margins } | { kind: "numbers" } | { kind: "combine"; after: number };

const TOOLS: [string, "organize" | PageDialog["kind"], LucideIcon][] = [
  ["Organize pages", "organize", LayoutList],
  ["Combine files", "combine", Files],
  ["Crop pages", "crop", Crop],
  ["Number pages", "numbers", Hash],
];

export function PageToolButtons({ onPick }: { onPick: (t: "organize" | PageDialog["kind"]) => void }) {
  return (
    <section aria-labelledby="tg-pages">
      <h2 id="tg-pages" className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-strong">
        Page tools
      </h2>
      <div className="grid grid-cols-2 gap-1.5">
        {TOOLS.map(([label, t, Icon]) => (
          <button key={t} type="button" onClick={() => onPick(t)} className="flex min-h-10 items-center gap-2 rounded-lg border border-line px-2 text-left text-xs font-semibold text-ink hover:border-slate-300 hover:bg-slate-50">
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}

const Label = ({ id, children }: { id: string; children: string }) => (
  <label htmlFor={id} className="mb-1 block text-xs font-semibold text-ink">
    {children}
  </label>
);
const field = `${inputClass} !h-9 !px-2 !text-sm`;

export function PageDialogs({ api, dialog, onClose, onNotice }: { api: EditorApi; dialog: PageDialog | null; onClose: () => void; onNotice: (text: string) => void }) {
  return (
    <>
      <Modal open={dialog?.kind === "crop"} title="Crop pages" onClose={onClose}>
        {dialog?.kind === "crop" && <CropForm api={api} page={dialog.page} initial={dialog.margins} onClose={onClose} onNotice={onNotice} />}
      </Modal>
      <Modal open={dialog?.kind === "numbers"} title="Number pages" onClose={onClose}>
        {dialog?.kind === "numbers" && <NumbersForm api={api} onClose={onClose} />}
      </Modal>
      <Modal open={dialog?.kind === "combine"} title="Combine files" onClose={onClose}>
        {dialog?.kind === "combine" && <CombineForm api={api} after={dialog.after} onClose={onClose} onNotice={onNotice} />}
      </Modal>
    </>
  );
}

const SIDES = ["top", "bottom", "left", "right"] as const;

function CropForm({ api, page: index, initial, onClose, onNotice }: { api: EditorApi; page: number; initial?: Margins; onClose: () => void; onNotice: (t: string) => void }) {
  const { pages } = api.doc;
  const page = pages[index]!;
  const [inches, setInches] = useState(() => Object.fromEntries(SIDES.map((k) => [k, String(Math.round(((initial?.[k] ?? 0) / 72) * 100) / 100)])) as Record<(typeof SIDES)[number], string>);
  const [all, setAll] = useState(false);
  const m = Object.fromEntries(SIDES.map((k) => [k, Math.max(0, Number(inches[k]) || 0) * 72])) as unknown as Margins;
  const w = page.width - m.left - m.right;
  const h = page.height - m.top - m.bottom;
  const nothing = SIDES.every((k) => m[k] === 0);
  const tooSmall = w < MIN_CROP || h < MIN_CROP;
  const targets = all ? pages.map((_, i) => i) : [index];
  const cropped = targets.filter((i) => {
    const p = pages[i]!;
    return p.kind === "pdf" && !!p.crop;
  });
  const k = 120 / Math.max(page.width, page.height);
  return (
    <div className="space-y-4 text-sm">
      <div className="flex gap-4">
        <div className="relative shrink-0 border border-line bg-slate-300" style={{ width: page.width * k, height: page.height * k }} aria-hidden>
          {!tooSmall && <div className="absolute border border-primary bg-white" style={{ left: m.left * k, top: m.top * k, width: w * k, height: h * k }} />}
        </div>
        <fieldset className="min-w-0 flex-1">
          <legend className="mb-1 text-xs font-semibold text-ink">Trim from each side (inches)</legend>
          <div className="grid grid-cols-2 gap-2">
            {SIDES.map((side) => (
              <div key={side}>
                <Label id={`crop-${side}`}>{side[0]!.toUpperCase() + side.slice(1)}</Label>
                <input id={`crop-${side}`} type="number" min={0} step={0.1} className={field} value={inches[side]} onChange={(e) => setInches({ ...inches, [side]: e.target.value })} />
              </div>
            ))}
          </div>
        </fieldset>
      </div>
      {tooSmall ? (
        <Alert tone="error">That trims away too much. Leave at least half an inch each way.</Alert>
      ) : (
        <p className="text-xs text-muted-strong">
          Page {index + 1} will be {(w / 72).toFixed(2)} × {(h / 72).toFixed(2)} inches.
        </p>
      )}
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          onClose(); // first: closing also puts the Crop tool away
          api.set({ tool: "crop", selectedId: null });
        }}
      >
        <Crop className="h-4 w-4" aria-hidden /> Draw the area on the page
      </Button>
      <div>
        <Label id="crop-scope">Apply to</Label>
        <select id="crop-scope" className={field} value={all ? "all" : "one"} onChange={(e) => setAll(e.target.value === "all")}>
          <option value="one">Page {index + 1} only</option>
          <option value="all">All pages ({pages.length})</option>
        </select>
      </div>
      <p className="text-xs text-muted-strong">Cropping hides the edges; what was there stays inside the file, so don't use it to remove private information.</p>
      <div className="flex flex-wrap justify-end gap-2">
        {cropped.length > 0 && (
          <Button
            variant="ghost"
            onClick={() => {
              api.uncropPages(cropped);
              onClose();
            }}
          >
            Undo cropping
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={nothing || tooSmall}
          onClick={() => {
            const n = api.cropPages(targets, m);
            if (n < targets.length) onNotice(`Cropped ${pluralize(n, "page")}. ${pluralize(targets.length - n, "page")} would have been too small, so left as is.`);
            onClose();
          }}
        >
          Crop
        </Button>
      </div>
    </div>
  );
}

const POSITIONS: [NumberPosition, string][] = [
  ["top-left", "Top left"],
  ["top-center", "Top center"],
  ["top-right", "Top right"],
  ["bottom-left", "Bottom left"],
  ["bottom-center", "Bottom center"],
  ["bottom-right", "Bottom right"],
];
const FORMATS: NumberFormat[] = ["n", "page-n", "n-of-total", "page-n-of-total"];

function NumbersForm({ api, onClose }: { api: EditorApi; onClose: () => void }) {
  const total = api.doc.pages.length;
  const current = api.doc.pageNumbers;
  const [n, setN] = useState<PageNumbering>(() => ({ ...DEFAULT_NUMBERING, ...current, from: Math.min(total, current?.from ?? 1) }));
  const u = (patch: Partial<PageNumbering>) => setN({ ...n, ...patch });
  const int = (v: string, min: number, max: number) => Math.max(min, Math.min(max, Math.round(Number(v)) || min));
  return (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label id="num-pos">Position</Label>
          <select id="num-pos" className={field} value={n.position} onChange={(e) => u({ position: e.target.value as NumberPosition })}>
            {POSITIONS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label id="num-format">Style</Label>
          <select id="num-format" className={field} value={n.format} onChange={(e) => u({ format: e.target.value as NumberFormat })}>
            {FORMATS.map((f) => (
              <option key={f} value={f}>
                {pageNumberText({ ...n, format: f }, n.from - 1, total)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label id="num-from">Begin on page</Label>
          <input id="num-from" type="number" min={1} max={total} className={field} value={n.from} onChange={(e) => u({ from: int(e.target.value, 1, total) })} />
        </div>
        <div>
          <Label id="num-start">First number</Label>
          <input id="num-start" type="number" min={0} max={99999} className={field} value={n.start} onChange={(e) => u({ start: int(e.target.value, 0, 99999) })} />
        </div>
        <div>
          <Label id="num-size">Text size</Label>
          <input id="num-size" type="number" min={6} max={36} className={field} value={n.size} onChange={(e) => u({ size: int(e.target.value, 6, 36) })} />
        </div>
        <div>
          <Label id="num-color">Color</Label>
          <input id="num-color" type="color" className="h-9 w-full cursor-pointer rounded-lg border border-line" value={n.color} onChange={(e) => u({ color: e.target.value })} />
        </div>
      </div>
      <p className="text-xs text-muted-strong">Numbers update by themselves when you add, remove or move pages.</p>
      <div className="flex flex-wrap justify-end gap-2">
        {current && (
          <Button
            variant="ghost"
            onClick={() => {
              api.setPageNumbers(null);
              onClose();
            }}
          >
            Remove numbers
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            api.setPageNumbers(n);
            onClose();
          }}
        >
          {current ? "Update numbers" : "Add numbers"}
        </Button>
      </div>
    </div>
  );
}

function CombineForm({ api, after, onClose, onNotice }: { api: EditorApi; after: number; onClose: () => void; onNotice: (t: string) => void }) {
  const { pages } = api.doc;
  const [at, setAt] = useState(pages.length);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(list: FileList | null) {
    const files = [...(list ?? [])];
    if (!files.length) return;
    setError(null);
    setBusy(true);
    try {
      const { accepted, rejected } = await validateFiles(files, { accept: ["pdf", "png", "jpeg"], ...LIMITS.pdf, maxFiles: 20 }, { count: 0, bytes: api.s.source?.length ?? 0 });
      if (rejected[0]) return setError(`${rejected[0].name}: ${rejected[0].reason}`);
      const r = await api.combineFiles(accepted.map((a) => ({ name: a.file.name, kind: a.kind as "pdf" | "png" | "jpeg", bytes: a.bytes })), at);
      const names = r.renamed.length ? ` Renamed because the name was already used: ${r.renamed.map((x) => `“${x.from}” is now “${x.to}”`).join(", ")}.` : "";
      onNotice(`Added ${pluralize(r.added, "page")} from ${pluralize(accepted.length, "file")}.${names}`);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 text-sm">
      <p className="text-muted-strong">Add the pages of other PDFs, or PNG and JPG pictures, to this form. Fields already in those PDFs stay fillable. Files stay on your device.</p>
      <div>
        <Label id="combine-at">Put the new pages</Label>
        <select id="combine-at" className={field} value={at} disabled={busy} onChange={(e) => setAt(Number(e.target.value))}>
          <option value={pages.length}>At the end</option>
          {after + 1 < pages.length && <option value={after + 1}>After page {after + 1}</option>}
          <option value={0}>At the beginning</option>
        </select>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      <label className={`flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line font-semibold hover:border-primary has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-primary ${busy ? "pointer-events-none opacity-60" : ""}`}>
        {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <FileUp className="h-5 w-5" aria-hidden />}
        {busy ? "Adding…" : "Choose files"}
        <input
          type="file"
          multiple
          disabled={busy}
          accept="application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg"
          className="sr-only"
          data-testid="combine-input"
          onChange={(e) => {
            void add(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
    </div>
  );
}
