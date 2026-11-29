/** Highlighter colors. They're drawn see-through (multiply blend), so the words underneath stay readable. */
export const HIGHLIGHT_COLORS: { name: string; hex: string }[] = [
  { name: "Yellow", hex: "#ffe500" },
  { name: "Green", hex: "#4ade80" },
  { name: "Blue", hex: "#38bdf8" },
  { name: "Pink", hex: "#f472b6" },
  { name: "Orange", hex: "#fb923c" },
  { name: "Purple", hex: "#a78bfa" },
];
export const DEFAULT_HIGHLIGHT = HIGHLIGHT_COLORS[0]!.hex;
/** How strongly a highlight tints the page, in the editor and in the exported PDF. */
export const HIGHLIGHT_OPACITY = 0.5;

const KEY = "pdfquick-forms:highlight-color";
const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/** The color picked last time (remembered in this browser only). */
export function loadHighlightColor(): string {
  try {
    const v = localStorage.getItem(KEY);
    return isHex(v) ? v.toLowerCase() : DEFAULT_HIGHLIGHT;
  } catch {
    return DEFAULT_HIGHLIGHT;
  }
}

export function saveHighlightColor(hex: string): void {
  if (!isHex(hex)) return;
  try {
    localStorage.setItem(KEY, hex.toLowerCase());
  } catch {
    // private mode or storage blocked: the choice just isn't remembered
  }
}

export function highlightColorName(hex: string | null | undefined): string {
  return HIGHLIGHT_COLORS.find((c) => c.hex === hex?.toLowerCase())?.name ?? "Custom";
}
