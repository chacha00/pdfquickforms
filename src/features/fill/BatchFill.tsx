import { useRef, useState } from "react";
import { Crown, FileSpreadsheet, Loader2 } from "lucide-react";
import { Alert, Button } from "../../components/ui/primitives";
import { downloadBlob, pdfBlob, zipFiles } from "../../lib/download";
import { baseName } from "../../lib/pdf/naming";
import { runJob } from "../../lib/pdf/workerClient";
import { hasPro } from "../../lib/purchases";
import { pluralize } from "../../lib/format";
import type { AnswerStyle, ExistingField } from "../../lib/pdf/forms/inspect";
import { parseCsv, planBatch, rowFileName, templateCsv, type BatchPlan } from "./batch";

/** Pro: fill this form once per spreadsheet row and download all the PDFs in a zip. Everything runs on this device. */
export function BatchFill({ file, fields, style, flatten }: { file: { bytes: Uint8Array; name: string }; fields: ExistingField[]; style: AnswerStyle; flatten: boolean }) {
  const [pro] = useState(() => hasPro());
  const [plan, setPlan] = useState<BatchPlan | null>(null);
  const [sheetName, setSheetName] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const base = baseName(file.name);

  if (!pro) {
    return (
      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-strong" data-testid="batch-locked">
        <Crown className="h-3.5 w-3.5 text-primary" aria-hidden />
        <strong className="text-ink">Batch fill · Pro:</strong> fill this form for every row of a spreadsheet and download them all at once.
        <a href="/premium" className="font-semibold text-primary underline">
          Get Pro
        </a>
      </p>
    );
  }

  async function run() {
    if (!plan || plan.error || !plan.rows.length) return;
    setMsg(null);
    const total = plan.rows.length;
    setProgress({ done: 0, total });
    try {
      const files = [];
      for (let i = 0; i < total; i++) {
        const row = plan.rows[i]!;
        const { outputs } = await runJob({ op: "fill", bytes: file.bytes, values: row.values, flatten, style });
        files.push({ name: rowFileName(base, row, i, total), blob: pdfBlob(outputs[0]!) });
        setProgress({ done: i + 1, total });
      }
      const zipName = `${base}-batch-${total}.zip`;
      downloadBlob(await zipFiles(files), zipName);
      setMsg({ tone: "success", text: `Downloaded ${zipName} with ${pluralize(total, "filled PDF")}.` });
    } catch (e) {
      setMsg({ tone: "error", text: `Batch fill stopped: ${(e as Error).message}` });
    } finally {
      setProgress(null);
    }
  }

  const problems = plan?.rows.filter((r) => r.problems.length) ?? [];

  return (
    <section aria-labelledby="batch-h" className="rounded-xl border border-line bg-slate-50 p-3" data-testid="batch-panel">
      <h2 id="batch-h" className="flex items-center gap-1.5 text-sm font-bold text-ink">
        <FileSpreadsheet className="h-4 w-4 text-primary" aria-hidden /> Batch fill from a spreadsheet
      </h2>
      <p className="mt-1 text-xs text-muted-strong">
        1. Download the template (one column per field). 2. Fill one row per PDF in Excel, Google Sheets or Numbers and save it as CSV. 3. Choose it here. Your font, color and the
        Download-as setting below are used. Nothing is uploaded.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => downloadBlob(new Blob([templateCsv(fields)], { type: "text/csv" }), `${base}-batch-template.csv`)}
          data-testid="batch-template"
        >
          Download spreadsheet template
        </Button>
        <Button size="sm" variant="secondary" onClick={() => input.current?.click()} disabled={progress !== null}>
          {sheetName ? "Choose a different CSV" : "Choose filled CSV"}
        </Button>
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          data-testid="batch-file"
          aria-label="Spreadsheet (CSV) to fill from"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setMsg(null);
            if (f.size > 5_000_000) return setPlan({ rows: [], unknownColumns: [], unusedFields: [], error: "That spreadsheet is over 5 MB. Split it into smaller files." });
            setSheetName(f.name);
            setPlan(planBatch(parseCsv(await f.text()), fields));
          }}
        />
        {plan && !plan.error && (
          <Button size="sm" onClick={() => void run()} disabled={progress !== null} data-testid="batch-run">
            {progress ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {progress ? `Filling ${progress.done} of ${progress.total}…` : `Fill ${pluralize(plan.rows.length, "PDF")} and download zip`}
          </Button>
        )}
      </div>
      {plan?.error && (
        <div className="mt-2">
          <Alert tone="error">{plan.error}</Alert>
        </div>
      )}
      {plan && !plan.error && (
        <div className="mt-2 space-y-1 text-xs text-muted-strong" role="status">
          <p>
            <strong className="text-ink">{sheetName}</strong>: {pluralize(plan.rows.length, "row")} ready.
          </p>
          {plan.unknownColumns.length > 0 && <p>Ignored columns that don't match a field: {plan.unknownColumns.join(", ")}.</p>}
          {plan.unusedFields.length > 0 && <p>Left as they are (no column): {plan.unusedFields.slice(0, 8).join(", ")}{plan.unusedFields.length > 8 ? `, and ${plan.unusedFields.length - 8} more` : ""}.</p>}
          {problems.length > 0 && (
            <p className="text-amber-800">
              {problems.slice(0, 3).map((r) => `Row ${r.line}: ${r.problems.join("; ")}`).join(". ")}
              {problems.length > 3 ? `, and ${problems.length - 3} more rows with issues` : ""}. Those answers are left blank.
            </p>
          )}
        </div>
      )}
      {msg && (
        <div className="mt-2">
          <Alert tone={msg.tone}>{msg.text}</Alert>
        </div>
      )}
    </section>
  );
}
