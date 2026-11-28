/**
 * Batch fill (Pro): one filled PDF per spreadsheet row. Pure helpers: CSV parsing,
 * the template CSV, and turning a row into field values. Runs in the browser.
 */
import type { ExistingField, FieldValue } from "../../lib/pdf/forms/inspect";

export const MAX_ROWS = 500;
/** Optional column that names each output file. */
export const FILE_NAME_COLUMN = "File name";

/** RFC 4180 CSV: quoted fields, "" escapes, commas/newlines inside quotes, CRLF or LF, optional BOM. Also accepts ; or tab separators. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.slice(0, src.search(/\r?\n|$/));
  const sep = [",", ";", "\t"].reduce((best, s) => (count(firstLine, s) > count(firstLine, best) ? s : best), ",");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const count = (s: string, ch: string) => s.split(ch).length - 1;

const csvCell = (v: string) => (/[",\r\n]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Fields a spreadsheet can fill (not read-only, not signatures). */
export function batchFields(fields: ExistingField[]): ExistingField[] {
  return fields.filter((f) => !f.readOnly && f.type !== "signature" && f.type !== "button" && f.type !== "unknown");
}

/** A CSV with one column per field, plus a hint row showing what each column accepts. */
export function templateCsv(fields: ExistingField[]): string {
  const fs = batchFields(fields);
  const hint = (f: ExistingField) =>
    f.type === "checkbox" ? "yes / no" : f.type === "radio" || f.type === "dropdown" ? (f.options ?? []).join(" | ") : f.type === "listbox" ? `${(f.options ?? []).join(" | ")} (separate several with ;)` : "";
  const header = [FILE_NAME_COLUMN, ...fs.map((f) => f.name)];
  const example = ["(optional: name for this PDF)", ...fs.map(hint)];
  return `﻿${[header, example].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

const YES = /^(y|yes|true|1|x|✓|✔|on|checked)$/i;

export interface BatchRow {
  /** 1-based row number in the spreadsheet (header = row 1). */
  line: number;
  fileName: string | null;
  values: Record<string, FieldValue>;
  problems: string[];
}

export interface BatchPlan {
  rows: BatchRow[];
  /** Columns that don't match a field (ignored). */
  unknownColumns: string[];
  /** Fields no column fills. */
  unusedFields: string[];
  error: string | null;
}

function matchOption(options: string[] | undefined, v: string): string | null {
  const o = (options ?? []).find((x) => x.toLowerCase() === v.toLowerCase());
  return o ?? null;
}

/** Read a parsed CSV against the form's fields. The first row is the header; a hint row from templateCsv is skipped. */
export function planBatch(table: string[][], fields: ExistingField[]): BatchPlan {
  const fs = batchFields(fields);
  const empty: BatchPlan = { rows: [], unknownColumns: [], unusedFields: [], error: null };
  if (table.length < 2) return { ...empty, error: "The spreadsheet needs a header row with field names, then one row per PDF." };
  const header = table[0]!.map((h) => h.trim());
  const byName = new Map(fs.map((f) => [f.name.toLowerCase(), f]));
  const cols = header.map((h) => (h.toLowerCase() === FILE_NAME_COLUMN.toLowerCase() ? "file" : (byName.get(h.toLowerCase()) ?? null)));
  if (!cols.some((c) => c && c !== "file")) return { ...empty, error: "None of the column headings match this form's field names. Download the spreadsheet template to get the right headings." };
  let body = table.slice(1);
  if (body[0]?.[0] === "(optional: name for this PDF)") body = body.slice(1);
  if (!body.length) return { ...empty, error: "The spreadsheet has headings but no rows to fill." };
  if (body.length > MAX_ROWS) return { ...empty, error: `That's ${body.length} rows. Batch fill does up to ${MAX_ROWS} at a time; split the spreadsheet into smaller files.` };

  const rows = body.map((cells, i): BatchRow => {
    const values: Record<string, FieldValue> = {};
    const problems: string[] = [];
    let fileName: string | null = null;
    cols.forEach((f, c) => {
      const raw = (cells[c] ?? "").trim();
      if (!f) return;
      if (f === "file") {
        fileName = raw || null;
        return;
      }
      if (raw === "") return;
      if (f.type === "checkbox") values[f.name] = YES.test(raw);
      else if (f.type === "radio" || f.type === "dropdown") {
        const o = matchOption(f.options, raw);
        if (o) values[f.name] = o;
        else if (f.type === "dropdown" && f.options?.length === 0) values[f.name] = raw;
        else problems.push(`"${raw}" isn't a choice for ${f.name}`);
      } else if (f.type === "listbox") {
        const picked = raw.split(/\s*;\s*/).filter(Boolean);
        const ok = picked.map((p) => matchOption(f.options, p)).filter((x): x is string => !!x);
        if (ok.length < picked.length) problems.push(`some choices for ${f.name} weren't recognized`);
        values[f.name] = f.multiSelect ? ok : ok.slice(0, 1);
      } else values[f.name] = f.maxLength ? raw.slice(0, f.maxLength) : raw;
    });
    return { line: i + 2 + (table.length - 1 - body.length), fileName, values, problems };
  });

  const used = new Set(cols.filter((c): c is ExistingField => !!c && c !== "file").map((f) => f.name));
  return {
    rows,
    unknownColumns: header.filter((h, i) => h && !cols[i]),
    unusedFields: fs.filter((f) => !used.has(f.name)).map((f) => f.name),
    error: null,
  };
}

/** File name for one output PDF. */
export function rowFileName(base: string, row: BatchRow, index: number, total: number): string {
  const n = String(index + 1).padStart(String(total).length, "0");
  const clean = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  const own = row.fileName ? clean(row.fileName.replace(/\.pdf$/i, "")) : "";
  return `${own || `${base}-${n}`}.pdf`;
}
