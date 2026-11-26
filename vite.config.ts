import { existsSync, readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

type Block = { pattern: string; headers: [string, string][] };

/** Parse a Cloudflare Pages `_headers` file into path blocks. */
function parseHeaders(file: string): Block[] {
  const blocks: Block[] = [];
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    if (/^\S/.test(line)) blocks.push({ pattern: line.trim(), headers: [] });
    else if (blocks.length && line.includes(":")) {
      const i = line.indexOf(":");
      blocks[blocks.length - 1]!.headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]);
    }
  }
  return blocks;
}

const matches = (pattern: string, path: string) =>
  pattern.endsWith("*") ? path.startsWith(pattern.slice(0, -1)) : pattern === path || pattern === path.replace(/\.html$/, "").replace(/\/index$/, "/");

/**
 * Serve the same headers as Cloudflare Pages from `vite preview`: the built
 * dist/_headers (which adds a strict CSP to document pages), with a header set
 * by two matching rules joined by a comma, as Cloudflare does. E2E tests run
 * against preview, so a CSP that breaks PDF.js, or a document page without its
 * strict CSP, fails the tests.
 */
function productionHeaders(): Plugin {
  return {
    name: "production-headers",
    configurePreviewServer(server) {
      const file = existsSync("dist/_headers") ? "dist/_headers" : "public/_headers";
      const blocks = parseHeaders(file);
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "/").split("?")[0]!;
        const out = new Map<string, string>();
        for (const b of blocks) {
          if (!matches(b.pattern, path)) continue;
          for (const [k, v] of b.headers) out.set(k, out.has(k) ? `${out.get(k)}, ${v}` : v);
        }
        // HSTS / upgrade-insecure-requests would break plain-http localhost.
        out.delete("Strict-Transport-Security");
        for (const [k, v] of out) res.setHeader(k, k === "Content-Security-Policy" ? v.replace(/;\s*upgrade-insecure-requests/g, "") : v);
        next();
      });
    },
  };
}

/** The dev server never loads the ad script: dev mode has no document-page separation. */
function stripAdLoaderInDev(): Plugin {
  return {
    name: "strip-ad-loader-in-dev",
    apply: "serve",
    transformIndexHtml: (html) => html.replace(/[ \t]*<script async src="https:\/\/pagead2\.googlesyndication\.com[^"]*"\s+crossorigin="anonymous"><\/script>\n?/, ""),
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), productionHeaders(), stripAdLoaderInDev()],
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
  worker: {
    format: "es",
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts", "tests/server/**/*.test.ts"],
  },
});
