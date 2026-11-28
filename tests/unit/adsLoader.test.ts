import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const code = readFileSync(new URL("../../public/ads-loader.js", import.meta.url), "utf8");

/** Run public/ads-loader.js against a fake page and return the scripts it added. */
function run(saved: string | null, opts: { throws?: boolean; client?: string | null } = {}) {
  const added: { src: string; async: boolean; crossOrigin: string }[] = [];
  const document = {
    currentScript: { getAttribute: () => (opts.client === undefined ? "ca-pub-123" : opts.client) },
    createElement: () => ({ src: "", async: false, crossOrigin: "" }),
    head: { appendChild: (s: (typeof added)[number]) => added.push(s) },
  };
  const localStorage = {
    getItem: () => {
      if (opts.throws) throw new Error("blocked");
      return saved;
    },
  };
  runInNewContext(code, { document, localStorage, encodeURIComponent, JSON });
  return added;
}

describe("public/ads-loader.js", () => {
  it("loads AdSense for visitors without Pro", () => {
    const s = run(null);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ src: "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-123", async: true, crossOrigin: "anonymous" });
    expect(run(JSON.stringify([{ productId: "pack-landlord", pro: false }]))).toHaveLength(1);
  });

  it("loads nothing for Pro, including licenses saved before the pro flag existed", () => {
    expect(run(JSON.stringify([{ productId: "pack-landlord" }, { productId: "x", pro: true }]))).toHaveLength(0);
    expect(run(JSON.stringify([{ productId: "pro-lifetime" }]))).toHaveLength(0);
  });

  it("still works when storage is blocked or corrupt, and needs a client id", () => {
    expect(run(null, { throws: true })).toHaveLength(1);
    expect(run("{not json")).toHaveLength(1);
    expect(run(null, { client: null })).toHaveLength(0);
  });
});
