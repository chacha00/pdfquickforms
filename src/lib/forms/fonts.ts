import type { EmbeddedFontFamily, FontFamily, StandardFontFamily } from "./model";

export interface FontInfo {
  id: FontFamily;
  label: string;
  /** CSS font-family used for the on-screen preview (same font files as the PDF for embedded fonts). */
  css: string;
  /** Embedded fonts are only offered for page text (headings, paragraphs). */
  embedded: boolean;
  hasItalic: boolean;
}

export const STANDARD_FONTS: FontInfo[] = [
  { id: "helvetica", label: "Helvetica", css: "Helvetica, Arial, sans-serif", embedded: false, hasItalic: true },
  { id: "times", label: "Times", css: '"Times New Roman", Times, serif', embedded: false, hasItalic: true },
  { id: "courier", label: "Courier", css: '"Courier New", Courier, monospace', embedded: false, hasItalic: true },
];

export const EMBEDDED_FONTS: FontInfo[] = [
  { id: "roboto", label: "Roboto", css: '"PDFQ Roboto", sans-serif', embedded: true, hasItalic: true },
  { id: "open-sans", label: "Open Sans", css: '"PDFQ Open Sans", sans-serif', embedded: true, hasItalic: true },
  { id: "montserrat", label: "Montserrat", css: '"PDFQ Montserrat", sans-serif', embedded: true, hasItalic: true },
  { id: "lora", label: "Lora", css: '"PDFQ Lora", serif', embedded: true, hasItalic: true },
  { id: "merriweather", label: "Merriweather", css: '"PDFQ Merriweather", serif', embedded: true, hasItalic: true },
  { id: "dancing-script", label: "Dancing Script", css: '"PDFQ Dancing Script", cursive', embedded: true, hasItalic: false },
];

export const ALL_FONTS: FontInfo[] = [...STANDARD_FONTS, ...EMBEDDED_FONTS];

const BY_ID = new Map(ALL_FONTS.map((f) => [f.id, f]));

export function fontInfo(id: FontFamily | undefined): FontInfo {
  return BY_ID.get(id ?? "helvetica") ?? STANDARD_FONTS[0]!;
}

export function isEmbeddedFont(id: FontFamily | undefined): id is EmbeddedFontFamily {
  return !!id && !!BY_ID.get(id)?.embedded;
}

const FIELD_FALLBACK: Record<EmbeddedFontFamily, StandardFontFamily> = {
  roboto: "helvetica",
  "open-sans": "helvetica",
  montserrat: "helvetica",
  lora: "times",
  merriweather: "times",
  "dancing-script": "helvetica",
};

/**
 * Fillable fields are redrawn by the PDF reader as people type, so they use the
 * standard fonts every reader has. Embedded fonts map to the closest one.
 */
export function fieldFont(id: FontFamily | undefined): StandardFontFamily {
  if (!id) return "helvetica";
  return isEmbeddedFont(id) ? FIELD_FALLBACK[id] : (id as StandardFontFamily);
}

/** Preset colors offered next to the color picker. */
export const COLOR_SWATCHES = [
  "#000000",
  "#374151",
  "#6b7280",
  "#ffffff",
  "#1d4ed8",
  "#0e7490",
  "#15803d",
  "#b45309",
  "#b91c1c",
  "#be185d",
  "#6d28d9",
  "#1e3a8a",
] as const;
