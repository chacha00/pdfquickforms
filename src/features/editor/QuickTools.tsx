import { useRef, useState } from "react";
import { ChevronDown, ChevronUp, Eraser, Highlighter, MessageSquarePlus, MousePointer2, Pencil, RotateCw, Signature, TextSelect, Type, ZoomIn, ZoomOut, type LucideIcon } from "lucide-react";
import { HIGHLIGHT_COLORS, saveHighlightColor } from "../../lib/forms/highlight";
import { INK_COLORS, INK_WIDTHS } from "../../lib/forms/ink";
import type { EditorApi, Tool } from "./useEditor";

const QUICK: [Tool | "sign", string, LucideIcon][] = [
  ["select", "Select", MousePointer2],
  ["note", "Comment", MessageSquarePlus],
  ["highlight", "Highlight", Highlighter],
  ["ink", "Draw", Pencil],
  ["add-text", "Text", Type],
  ["edit-text", "Edit text", TextSelect],
  ["erase", "Eraser", Eraser],
  ["sign", "Sign", Signature],
];

/** Floating toolbar beside the page (along the bottom on phones). */
export function QuickToolbar({ api, onSign }: { api: EditorApi; onSign: () => void }) {
  const { s } = api;
  const tools = QUICK.filter(([t]) => (t === "edit-text" || t === "erase" ? !!s.source : true));
  return (
    <div className="pointer-events-none absolute inset-x-2 bottom-16 z-30 flex flex-col items-center gap-2 md:inset-x-auto md:bottom-auto md:left-2 md:top-4 md:flex-col-reverse">
      {(s.tool === "highlight" || s.tool === "ink") && (
        <div className="pointer-events-auto rounded-xl border border-line bg-surface shadow-lift">{s.tool === "highlight" ? <HighlightColors api={api} /> : <InkOptions api={api} />}</div>
      )}
      <div role="toolbar" aria-label="Quick tools" className="pointer-events-auto flex gap-0.5 rounded-xl border border-line bg-surface p-1 shadow-lift md:flex-col">
        {tools.map(([t, label, Icon]) => (
          <button
            key={t}
            type="button"
            aria-label={label}
            title={label}
            aria-pressed={t === "sign" ? undefined : s.tool === t}
            onClick={() => (t === "sign" ? onSign() : api.set({ tool: s.tool === t ? "select" : t, selectedId: null }))}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink hover:bg-slate-100 aria-pressed:bg-primary aria-pressed:text-white"
          >
            <Icon className="h-[18px] w-[18px]" aria-hidden />
          </button>
        ))}
      </div>
    </div>
  );
}

function Swatches({ colors, current, onPick, customLabel }: { colors: { name: string; hex: string }[]; current: string; onPick: (hex: string) => void; customLabel: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 md:flex-col">
      {colors.map((c) => (
        <button
          key={c.hex}
          type="button"
          aria-label={c.name}
          aria-pressed={current === c.hex}
          title={c.name}
          onClick={() => onPick(c.hex)}
          className={`h-7 w-7 rounded-full md:h-6 md:w-6 border ${current === c.hex ? "border-primary ring-2 ring-primary ring-offset-1" : "border-line"}`}
          style={{ background: c.hex }}
        />
      ))}
      <label className="inline-flex items-center gap-1 text-xs text-muted-strong" title="Pick any color">
        <input type="color" aria-label={customLabel} value={current} onChange={(e) => onPick(e.target.value)} className="h-7 w-8 cursor-pointer rounded border border-line" />
        <span className="md:hidden">Custom</span>
      </label>
    </div>
  );
}

/** Color choices for the Highlight tool. The pick is remembered for next time. */
function HighlightColors({ api }: { api: EditorApi }) {
  return (
    <div role="group" aria-labelledby="hl-colors" data-testid="highlight-colors" className="p-2">
      <p id="hl-colors" className="mb-1.5 text-xs font-semibold text-ink md:sr-only">
        Highlight color
      </p>
      <Swatches
        colors={HIGHLIGHT_COLORS}
        current={api.s.highlightColor}
        customLabel="Custom highlight color"
        onPick={(hex) => {
          api.set({ highlightColor: hex });
          saveHighlightColor(hex);
        }}
      />
    </div>
  );
}

function InkOptions({ api }: { api: EditorApi }) {
  const { inkColor, inkWidth } = api.s;
  return (
    <div role="group" aria-labelledby="ink-opts" data-testid="ink-options" className="space-y-2 p-2">
      <p id="ink-opts" className="text-xs font-semibold text-ink md:sr-only">
        Pen
      </p>
      <Swatches colors={INK_COLORS} current={inkColor} customLabel="Custom pen color" onPick={(hex) => api.set({ inkColor: hex })} />
      <div className="flex gap-1 md:flex-col">
        {INK_WIDTHS.map((w) => (
          <button
            key={w.pt}
            type="button"
            aria-label={`${w.name} line`}
            title={`${w.name} line`}
            aria-pressed={inkWidth === w.pt}
            onClick={() => api.set({ inkWidth: w.pt })}
            className="flex h-8 flex-1 items-center justify-center rounded-lg border border-line px-3 hover:bg-slate-50 md:w-7 md:flex-none md:px-0.5 aria-pressed:border-primary aria-pressed:bg-primary-soft"
          >
            <span className="block w-6 rounded-full md:w-4" style={{ height: w.pt, background: inkColor }} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Page x of y, turn page and zoom: floats over the bottom of the page (top right on phones). */
export function ViewBar({ current, total, onGo, onRotate, onZoom }: { current: number; total: number; onGo: (index: number) => void; onRotate?: () => void; onZoom: (dir: 1 | -1) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const go = () => {
    const n = Math.round(Number(typed));
    if (typed !== null && typed !== "" && Number.isFinite(n)) onGo(Math.max(1, Math.min(total, n)) - 1);
    setTyped(null);
  };
  const btn = "inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink hover:bg-slate-100 disabled:opacity-30";
  return (
    <div className="pointer-events-none absolute right-2 top-2 z-30 md:inset-x-0 md:bottom-16 md:top-auto md:flex md:justify-center lg:bottom-3">
      <div role="toolbar" aria-label="Page view" className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-line bg-surface p-1 text-sm shadow-lift">
        <button type="button" className={btn} aria-label="Previous page" title="Previous page" disabled={current <= 0} onClick={() => onGo(current - 1)}>
          <ChevronUp className="h-4 w-4" aria-hidden />
        </button>
        <input
          ref={input}
          aria-label="Page number"
          inputMode="numeric"
          className="h-7 w-9 rounded-md border border-line text-center"
          value={typed ?? String(current + 1)}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={go}
          onKeyDown={(e) => e.key === "Enter" && input.current?.blur()}
        />
        <span className="whitespace-nowrap px-1 text-muted-strong">/ {total}</span>
        <button type="button" className={btn} aria-label="Next page" title="Next page" disabled={current >= total - 1} onClick={() => onGo(current + 1)}>
          <ChevronDown className="h-4 w-4" aria-hidden />
        </button>
        {onRotate && (
          <button type="button" className={btn} aria-label="Turn this page" title="Turn this page" onClick={onRotate}>
            <RotateCw className="h-4 w-4" aria-hidden />
          </button>
        )}
        <button type="button" className={btn} aria-label="Smaller" title="Smaller" onClick={() => onZoom(-1)}>
          <ZoomOut className="h-4 w-4" aria-hidden />
        </button>
        <button type="button" className={btn} aria-label="Larger" title="Larger" onClick={() => onZoom(1)}>
          <ZoomIn className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
