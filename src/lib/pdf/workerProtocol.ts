import type { Project, ProjectImage } from "../forms/model";
import type { AnswerStyle, FieldValue, PdfInspection } from "./forms/inspect";
import type { ExportSummary } from "./forms/exportProject";
import type { CombineFile, CombineResult } from "./forms/combine";

export type WorkerJob =
  | { op: "inspect"; bytes: Uint8Array }
  | { op: "export"; source: Uint8Array | null; project: Project; images: Record<string, ProjectImage> }
  | { op: "combine"; source: Uint8Array | null; files: CombineFile[]; reserved: string[] }
  | { op: "fill"; bytes: Uint8Array; values: Record<string, FieldValue>; flatten: boolean; style?: AnswerStyle | null };

export type WorkerData = PdfInspection | ExportSummary | CombineResult | null;

export type WorkerRequest = WorkerJob & { id: number };

export type WorkerResponse =
  | { id: number; type: "progress"; fraction: number }
  | { id: number; type: "done"; outputs: Uint8Array[]; data: WorkerData }
  | { id: number; type: "error"; code: string; message: string };
