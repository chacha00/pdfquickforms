import { describe, expect, it } from "vitest";
import { MAX_ROWS, parseCsv, planBatch, rowFileName, templateCsv } from "../../src/features/fill/batch";
import type { ExistingField } from "../../src/lib/pdf/forms/inspect";

const f = (name: string, type: ExistingField["type"], extra: Partial<ExistingField> = {}): ExistingField =>
  ({ name, type, readOnly: false, required: false, value: type === "checkbox" ? false : "", widgets: [], ...extra }) as ExistingField;

const FIELDS = [
  f("Name", "text"),
  f("Agree", "checkbox"),
  f("Size", "radio", { options: ["Small", "Large"] }),
  f("Color", "dropdown", { options: ["Red", "Blue"] }),
  f("Toppings", "listbox", { options: ["Ham", "Olives", "Onion"], multiSelect: true }),
  f("Locked", "text", { readOnly: true }),
  f("Sign", "signature"),
];

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, commas and newlines in cells, CRLF and a BOM", () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n"two\nlines",z\n')).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
      ["two\nlines", "z"],
    ]);
  });
  it("detects semicolon and tab separators and skips blank lines", () => {
    expect(parseCsv("a;b\n1;2\n\n")).toEqual([["a", "b"], ["1", "2"]]);
    expect(parseCsv("a\tb\n1\t2")).toEqual([["a", "b"], ["1", "2"]]);
  });
});

describe("templateCsv", () => {
  it("has a file-name column, one column per fillable field, and a hint row", () => {
    const rows = parseCsv(templateCsv(FIELDS));
    expect(rows[0]).toEqual(["File name", "Name", "Agree", "Size", "Color", "Toppings"]);
    expect(rows[1]![2]).toBe("yes / no");
    expect(rows[1]![3]).toBe("Small | Large");
  });
});

describe("planBatch", () => {
  it("turns rows into values, matching choices case-insensitively", () => {
    const table = parseCsv(templateCsv(FIELDS) + "ada,Ada Lovelace,yes,large,blue,ham; ONION\n,Grace,no,Small,,\n");
    const p = planBatch(table, FIELDS);
    expect(p.error).toBeNull();
    expect(p.rows).toHaveLength(2); // hint row skipped
    expect(p.rows[0]).toMatchObject({ line: 3, fileName: "ada", values: { Name: "Ada Lovelace", Agree: true, Size: "Large", Color: "Blue", Toppings: ["Ham", "Onion"] }, problems: [] });
    expect(p.rows[1]!.values).toEqual({ Name: "Grace", Agree: false, Size: "Small" });
  });

  it("reports bad choices, unknown columns and unused fields", () => {
    const p = planBatch(parseCsv("Name,Size,Nickname\nAda,Huge,Countess\n"), FIELDS);
    expect(p.rows[0]!.values).toEqual({ Name: "Ada" });
    expect(p.rows[0]!.problems[0]).toMatch(/Huge/);
    expect(p.unknownColumns).toEqual(["Nickname"]);
    expect(p.unusedFields).toEqual(["Agree", "Color", "Toppings"]);
  });

  it("explains empty, unmatched and oversized sheets", () => {
    expect(planBatch(parseCsv("Name\n"), FIELDS).error).toMatch(/one row per PDF/);
    expect(planBatch(parseCsv("Foo,Bar\n1,2\n"), FIELDS).error).toMatch(/match this form/);
    expect(planBatch(parseCsv(`Name\n${"x\n".repeat(MAX_ROWS + 1)}`), FIELDS).error).toMatch(/up to 500/);
  });

  it("never fills read-only fields or signatures", () => {
    const p = planBatch(parseCsv("Name,Locked,Sign\nA,B,C\n"), FIELDS);
    expect(p.rows[0]!.values).toEqual({ Name: "A" });
    expect(p.unknownColumns).toEqual(["Locked", "Sign"]);
  });
});

describe("rowFileName", () => {
  it("uses the File name column, cleaned, or a numbered default", () => {
    const row = (fileName: string | null) => ({ line: 2, fileName, values: {}, problems: [] });
    expect(rowFileName("form", row('Ada / "Lovelace".pdf'), 0, 12)).toBe("Ada Lovelace.pdf");
    expect(rowFileName("form", row(null), 2, 12)).toBe("form-03.pdf");
  });
});
