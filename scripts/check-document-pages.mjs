// Build guard: fails the build if any page where documents are opened could run
// third-party code. Runs after prerender as part of `npm run build`.
//  - Every document page's HTML may only load scripts from this site.
//  - dist/_headers must give every document page the strict CSP.
// See src/lib/pageKind.ts and the Security & HIPAA page.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const data = JSON.parse(readFileSync(join(root, "src", "content", "site.json"), "utf8"));
const DOCUMENT_PAGES = [...data.documentPages, ...data.landings.map((l) => l.path)];
const problems = [];

for (const path of DOCUMENT_PAGES) {
  const file = path === "/" ? join(dist, "index.html") : join(dist, `${path.slice(1)}.html`);
  if (!existsSync(file)) {
    problems.push(`${path}: ${file} is missing`);
    continue;
  }
  const html = readFileSync(file, "utf8");
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) {
    if (!m[1].startsWith("/") || m[1].startsWith("//")) problems.push(`${path}: loads a third-party script ${m[1]}`);
  }
  for (const m of html.matchAll(/<(?:link|iframe|img)\b[^>]*\b(?:href|src)\s*=\s*["'](https?:)?\/\/([^"'/]+)/gi)) {
    if (!/<link\b[^>]*rel=["'](?:canonical|alternate)["']/i.test(m[0])) problems.push(`${path}: references outside host ${m[2]}`);
  }
  if (/googlesyndication|doubleclick|googletagmanager|google-analytics/i.test(html.replace(/<meta name="google-adsense-account"[^>]*>/, ""))) {
    problems.push(`${path}: contains an ad or tracking reference`);
  }
}

const headers = readFileSync(join(dist, "_headers"), "utf8");
const blocks = new Map();
let current = null;
for (const line of headers.split(/\r?\n/)) {
  if (/^\S/.test(line) && !line.startsWith("#")) current = blocks.set(line.trim(), blocks.get(line.trim()) ?? []).get(line.trim());
  else if (current && /^\s+Content-Security-Policy:/i.test(line)) current.push(line.split(":").slice(1).join(":").trim());
}
for (const path of DOCUMENT_PAGES) {
  const csp = blocks.get(path) ?? [];
  const strict = csp.some((c) => /(^|;)\s*script-src 'self' 'wasm-unsafe-eval'\s*;/.test(c) && /(^|;)\s*connect-src 'self'\s*;/.test(c) && /(^|;)\s*frame-src 'self'\s*;/.test(c));
  if (!strict) problems.push(`${path}: no strict Content-Security-Policy block in dist/_headers`);
}

if (problems.length) {
  console.error(`Document page check FAILED:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`Document page check passed: ${DOCUMENT_PAGES.length} pages load no third-party code and have a strict CSP.`);
