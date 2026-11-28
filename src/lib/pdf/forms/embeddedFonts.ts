/**
 * Font files for the embedded fonts, bundled with the app (same origin; no font
 * CDN) and loaded only when a form uses them. WOFF, Latin subset: the PDF's text
 * is limited to WinAnsi characters anyway.
 */
import type { EmbeddedFontFamily } from "../../forms/model";

type Variant = "400-normal" | "700-normal" | "400-italic" | "700-italic";
type Loader = () => Promise<{ default: string }>;

const FILES: Record<EmbeddedFontFamily, Partial<Record<Variant, Loader>>> = {
  roboto: {
    "400-normal": () => import("@fontsource/roboto/files/roboto-latin-400-normal.woff?inline"),
    "700-normal": () => import("@fontsource/roboto/files/roboto-latin-700-normal.woff?inline"),
    "400-italic": () => import("@fontsource/roboto/files/roboto-latin-400-italic.woff?inline"),
    "700-italic": () => import("@fontsource/roboto/files/roboto-latin-700-italic.woff?inline"),
  },
  "open-sans": {
    "400-normal": () => import("@fontsource/open-sans/files/open-sans-latin-400-normal.woff?inline"),
    "700-normal": () => import("@fontsource/open-sans/files/open-sans-latin-700-normal.woff?inline"),
    "400-italic": () => import("@fontsource/open-sans/files/open-sans-latin-400-italic.woff?inline"),
    "700-italic": () => import("@fontsource/open-sans/files/open-sans-latin-700-italic.woff?inline"),
  },
  montserrat: {
    "400-normal": () => import("@fontsource/montserrat/files/montserrat-latin-400-normal.woff?inline"),
    "700-normal": () => import("@fontsource/montserrat/files/montserrat-latin-700-normal.woff?inline"),
    "400-italic": () => import("@fontsource/montserrat/files/montserrat-latin-400-italic.woff?inline"),
    "700-italic": () => import("@fontsource/montserrat/files/montserrat-latin-700-italic.woff?inline"),
  },
  lora: {
    "400-normal": () => import("@fontsource/lora/files/lora-latin-400-normal.woff?inline"),
    "700-normal": () => import("@fontsource/lora/files/lora-latin-700-normal.woff?inline"),
    "400-italic": () => import("@fontsource/lora/files/lora-latin-400-italic.woff?inline"),
    "700-italic": () => import("@fontsource/lora/files/lora-latin-700-italic.woff?inline"),
  },
  merriweather: {
    "400-normal": () => import("@fontsource/merriweather/files/merriweather-latin-400-normal.woff?inline"),
    "700-normal": () => import("@fontsource/merriweather/files/merriweather-latin-700-normal.woff?inline"),
    "400-italic": () => import("@fontsource/merriweather/files/merriweather-latin-400-italic.woff?inline"),
    "700-italic": () => import("@fontsource/merriweather/files/merriweather-latin-700-italic.woff?inline"),
  },
  "dancing-script": {
    "400-normal": () => import("@fontsource/dancing-script/files/dancing-script-latin-400-normal.woff?inline"),
    "700-normal": () => import("@fontsource/dancing-script/files/dancing-script-latin-700-normal.woff?inline"),
  },
};

/** Decodes a base64 data URL without fetch (the strict CSP's connect-src doesn't allow data:). */
function dataUrlBytes(url: string): Uint8Array {
  const b64 = url.slice(url.indexOf(",") + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function embeddedFontBytes(family: EmbeddedFontFamily, bold: boolean, italic: boolean): Promise<Uint8Array> {
  const files = FILES[family];
  const w = bold ? "700" : "400";
  const load = files[`${w}-${italic ? "italic" : "normal"}` as Variant] ?? files[`${w}-normal` as Variant]!;
  return dataUrlBytes((await load()).default);
}
