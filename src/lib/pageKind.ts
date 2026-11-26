/**
 * Document pages vs. content pages.
 *
 * Document pages are every page where a visitor can open, edit, fill or
 * download a document. They never load third-party code: the build strips
 * the ad script from their HTML and serves them with a strict
 * Content-Security-Policy (see scripts/prerender.mjs).
 *
 * Content pages (guides, templates gallery, legal pages, premium) may show ads.
 *
 * Because a single-page app keeps scripts loaded across in-app navigation,
 * moving between the two kinds always triggers a full page load (see App.tsx),
 * so an ad script loaded on a content page is never present on a document page.
 */
import data from "../content/site.json";

export const DOCUMENT_PAGES: readonly string[] = [...data.documentPages, ...data.landings.map((l) => l.path)];

const normalize = (p: string) => (p.length > 1 ? p.replace(/\/+$/, "") : p) || "/";

export function isDocumentPage(pathname: string): boolean {
  return DOCUMENT_PAGES.includes(normalize(pathname));
}
