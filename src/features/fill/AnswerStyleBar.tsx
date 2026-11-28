import { useId } from "react";
import { COLOR_SWATCHES, EMBEDDED_FONTS, STANDARD_FONTS, fontInfo } from "../../lib/forms/fonts";
import type { FontFamily } from "../../lib/forms/model";
import type { AnswerStyle } from "../../lib/pdf/forms/inspect";
import { isNoLocalSave } from "../../lib/storage/privateMode";

export const DEFAULT_ANSWER_STYLE: AnswerStyle = { font: "helvetica", bold: false, italic: false, color: "#000000", size: null };
const KEY = "pdfquick-forms:answer-style";
const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20];

/** The look of your answers is a preference, not document data: remembered unless saving on this device is off. */
export function loadAnswerStyle(): AnswerStyle {
  try {
    if (isNoLocalSave()) return DEFAULT_ANSWER_STYLE;
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<AnswerStyle> | null;
    if (!raw) return DEFAULT_ANSWER_STYLE;
    return {
      font: fontInfo(raw.font).id,
      bold: !!raw.bold,
      italic: !!raw.italic,
      color: typeof raw.color === "string" && /^#[0-9a-f]{6}$/i.test(raw.color) ? raw.color.toLowerCase() : "#000000",
      size: typeof raw.size === "number" && SIZES.includes(raw.size) ? raw.size : null,
    };
  } catch {
    return DEFAULT_ANSWER_STYLE;
  }
}

export function saveAnswerStyle(s: AnswerStyle) {
  try {
    if (isNoLocalSave()) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: the choice just isn't remembered */
  }
}

export function AnswerStyleBar({ value, onChange }: { value: AnswerStyle; onChange: (s: AnswerStyle) => void }) {
  const id = useId();
  const set = (patch: Partial<AnswerStyle>) => onChange({ ...value, ...patch });
  const info = fontInfo(value.font);
  const select = "h-9 rounded-lg border border-line bg-surface px-2 text-sm text-ink";
  return (
    <fieldset className="flex flex-wrap items-end gap-x-4 gap-y-2" data-testid="answer-style">
      <legend className="mb-1 text-xs font-bold uppercase tracking-wide text-muted-strong">Your answers' style</legend>
      <div>
        <label htmlFor={`${id}-font`} className="mb-1 block text-xs font-semibold text-ink">
          Font
        </label>
        <select
          id={`${id}-font`}
          className={select}
          value={value.font}
          style={{ fontFamily: info.css }}
          onChange={(e) => {
            const font = e.target.value as FontFamily;
            set({ font, italic: fontInfo(font).hasItalic && value.italic });
          }}
        >
          {[...STANDARD_FONTS, ...EMBEDDED_FONTS].map((f) => (
            <option key={f.id} value={f.id} style={{ fontFamily: f.css }}>
              {f.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-size`} className="mb-1 block text-xs font-semibold text-ink">
          Size
        </label>
        <select id={`${id}-size`} className={select} value={value.size ?? "auto"} onChange={(e) => set({ size: e.target.value === "auto" ? null : Number(e.target.value) })}>
          <option value="auto">As designed</option>
          {SIZES.map((n) => (
            <option key={n} value={n}>
              {n} pt
            </option>
          ))}
        </select>
      </div>
      <div className="flex h-9 items-center gap-3">
        <label className="flex items-center gap-1.5 text-sm text-ink">
          <input type="checkbox" className="h-4 w-4 accent-primary" checked={value.bold} onChange={(e) => set({ bold: e.target.checked })} /> Bold
        </label>
        <label className={`flex items-center gap-1.5 text-sm text-ink ${info.hasItalic ? "" : "opacity-50"}`}>
          <input type="checkbox" className="h-4 w-4 accent-primary" disabled={!info.hasItalic} checked={value.italic} onChange={(e) => set({ italic: e.target.checked })} /> Italic
        </label>
      </div>
      <div role="group" aria-label="Answer color">
        <span className="mb-1 block text-xs font-semibold text-ink">Color</span>
        <div className="flex flex-wrap items-center gap-1">
          {COLOR_SWATCHES.filter((c) => c !== "#ffffff").map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Answer color ${c}`}
              aria-pressed={value.color === c}
              title={c}
              onClick={() => set({ color: c })}
              className={`h-7 w-7 rounded-md border ${value.color === c ? "border-primary ring-2 ring-primary ring-offset-1" : "border-line"}`}
              style={{ background: c }}
            />
          ))}
          <label className="sr-only" htmlFor={`${id}-custom`}>
            Custom answer color
          </label>
          <input id={`${id}-custom`} type="color" value={value.color} onChange={(e) => set({ color: e.target.value.toLowerCase() })} className="h-7 w-9 cursor-pointer rounded border border-line" />
        </div>
      </div>
    </fieldset>
  );
}
