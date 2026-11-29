import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { PageBackground } from "../../components/canvas/PageBackground";
import { FieldControl } from "../../components/fields/FieldControl";
import { TYPE_LABEL, createElement, type El, type ElementType, type PageModel } from "../../lib/forms/model";
import { pageTextLines, type TextLine } from "./pageText";
import { coverColor, dragBox, edgePoints, sampleImage } from "./erase";
import { HIGHLIGHT_OPACITY } from "../../lib/forms/highlight";
import type { Guides } from "../../lib/forms/snap";
import type { ExistingField, FieldValue } from "../../lib/pdf/forms/inspect";
import { ElementBox } from "./ElementBox";
import type { EditorApi, Tool } from "./useEditor";

export const TOOL_MIME = "application/x-pdfquick-tool";

const lineCache = new WeakMap<PDFDocumentProxy, Map<number, Promise<TextLine[]>>>();
function cachedLines(pdf: PDFDocumentProxy, index: number): Promise<TextLine[]> {
  let m = lineCache.get(pdf);
  if (!m) lineCache.set(pdf, (m = new Map()));
  let p = m.get(index);
  if (!p) m.set(index, (p = pageTextLines(pdf, index).catch(() => [])));
  return p;
}

const lineBox = (l: TextLine) => ({ left: l.left - 1.5, top: l.baseline - l.size * 0.95, width: l.width + 3, height: l.size * 1.25 });
const covers = (a: { left: number; top: number; width: number; height: number }, b: typeof a) =>
  a.left <= b.left + 1 && a.top <= b.top + 1 && a.left + a.width >= b.left + b.width - 1 && a.top + a.height >= b.top + b.height - 1;

export function PageFrame({
  api,
  page,
  index,
  total,
  scale,
  pdf,
  existing,
  focusId,
  onFocused,
  onPlaced,
}: {
  api: EditorApi;
  page: PageModel;
  index: number;
  total: number;
  scale: number;
  pdf: PDFDocumentProxy | null;
  existing: ExistingField[];
  focusId: string | null;
  onFocused: () => void;
  onPlaced: (el: El) => void;
}) {
  const { s, doc } = api;
  const [guides, setGuides] = useState<Guides | null>(null);
  const els = useMemo(() => doc.elements.filter((e) => e.pageId === page.id), [doc.elements, page.id]);
  const tool: Tool = s.tool;
  const design = s.mode === "design";
  const w = page.width * scale;
  const h = page.height * scale;
  const editingText = design && tool === "edit-text" && page.kind === "pdf" && !!pdf;
  const [lines, setLines] = useState<TextLine[] | null>(null);
  useEffect(() => {
    if (!editingText || page.kind !== "pdf" || !pdf) return;
    let live = true;
    void cachedLines(pdf, page.index).then((l) => live && setLines(l));
    return () => {
      live = false;
    };
  }, [editingText, pdf, page]);
  const erasing = design && tool === "erase";
  /** Eraser and Highlight both work by dragging a box over the page. */
  const dragTool = erasing || (design && tool === "highlight");
  const frameRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const whiteouts = els.filter((e) => e.type === "whiteout");
  const editable = editingText ? (lines ?? []).filter((l) => !whiteouts.some((wo) => covers(wo, lineBox(l)))) : [];

  /** Cover a line of the PDF's own text and put an editable copy of it on top (one undo step). */
  function replaceLine(l: TextLine) {
    const cover = { ...createElement("whiteout", page.id, { x: 0, y: 0 }, { elements: [] }), ...lineBox(l) };
    const size = Math.max(4, Math.round(l.size * 10) / 10);
    const text = {
      ...createElement("paragraph", page.id, { x: 0, y: 0 }, { elements: [] }),
      left: l.left,
      top: l.baseline - size * 0.8, // the export puts the first baseline at 0.8 × size
      width: Math.min(page.width - l.left, l.width * 1.3 + size * 2),
      height: size * 1.4,
      value: l.text,
      font: l.font,
      bold: l.bold,
      italic: l.italic,
      fontSize: size,
      color: "#000000",
      background: null,
      border: null,
    };
    api.addElements([cover, text], text.id);
    onPlaced(text);
  }

  const toPage = (clientX: number, clientY: number, rect: DOMRect) => ({
    x: Math.max(0, Math.min(page.width, (clientX - rect.left) / scale)),
    y: Math.max(0, Math.min(page.height, (clientY - rect.top) / scale)),
  });

  /** Finish an Eraser drag: cover the area in the page's own background color. */
  function finishErase(d: { x0: number; y0: number; x1: number; y1: number }) {
    const box = dragBox({ x: d.x0, y: d.y0 }, { x: d.x1, y: d.y1 });
    if (box.width < 2 || box.height < 2) return;
    const img = page.kind === "pdf" ? (frameRef.current?.querySelector("img") ?? null) : null;
    const background = coverColor(sampleImage(img, edgePoints(box, page.width, page.height), page.width));
    const cover = { ...createElement("whiteout", page.id, { x: 0, y: 0 }, { elements: [] }), ...box, background };
    api.addElements([cover], cover.id);
    api.set({ tool: "erase" }); // keep erasing until the person picks another tool
  }

  /** Finish a Highlight drag: a see-through band in the chosen color. */
  function finishHighlight(d: { x0: number; y0: number; x1: number; y1: number }) {
    const box = dragBox({ x: d.x0, y: d.y0 }, { x: d.x1, y: d.y1 });
    if (box.width < 2 || box.height < 2) return;
    const band = { ...createElement("highlight", page.id, { x: 0, y: 0 }, { elements: [] }), ...box, background: s.highlightColor };
    api.addElements([band], band.id);
    api.set({ tool: "highlight" }); // keep highlighting until the person picks another tool
  }

  function place(type: ElementType, clientX: number, clientY: number, rect: DOMRect) {
    const el = api.addElement(type, page.id, { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale });
    if (el) onPlaced(el);
  }

  return (
    <section aria-label={`Page ${index + 1} of ${total}`} className="mx-auto" style={{ width: w }} data-page-index={index}>
      <div ref={frameRef} className="relative bg-white shadow-lift ring-1 ring-slate-300" style={{ width: w, height: h }}>
        <PageBackground doc={page.kind === "pdf" ? pdf : null} index={page.kind === "pdf" ? page.index : null} width={w} height={h} />
        <div
          data-testid={`page-surface-${index + 1}`}
          className={`absolute inset-0 ${design && tool !== "select" && tool !== "edit-text" ? "cursor-crosshair" : ""} ${dragTool ? "touch-none" : ""}`}
          onPointerDown={(e) => {
            if (e.target !== e.currentTarget || !design) return;
            if (tool === "select") return api.set({ selectedId: null });
            if (tool === "edit-text" || tool === "erase" || dragTool) return;
            e.preventDefault(); // keep focus on the field we're about to create
            place(tool, e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
          }}
          onPointerDownCapture={(e) => {
            // While erasing or highlighting, a drag can start anywhere, even on top of a box already placed.
            if (dragTool && e.button === 0) {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              const p = toPage(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
              setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
            }
          }}
          onPointerMove={(e) => {
            if (!drag) return;
            const p = toPage(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
            setDrag({ ...drag, x1: p.x, y1: p.y });
          }}
          onPointerUp={(e) => {
            if (!drag) return;
            const p = toPage(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
            setDrag(null);
            const done = { ...drag, x1: p.x, y1: p.y };
            if (tool === "highlight") finishHighlight(done);
            else finishErase(done);
          }}
          onPointerCancel={() => setDrag(null)}
          onDragOver={(e) => {
            if (design && e.dataTransfer.types.includes(TOOL_MIME)) e.preventDefault();
          }}
          onDrop={(e) => {
            const type = e.dataTransfer.getData(TOOL_MIME) as ElementType;
            if (!type || !design) return;
            e.preventDefault();
            place(type, e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
          }}
        >
          {existing.flatMap((f) =>
            f.widgets
              .filter((wd) => page.kind === "pdf" && wd.page === page.index)
              .map((wd, wi) => {
                const value = (s.history.present.existingValues[f.name] ?? f.value) as FieldValue;
                const kind = f.type === "text" ? (f.multiline ? "multiline" : "text") : f.type === "checkbox" || f.type === "radio" || f.type === "dropdown" || f.type === "listbox" || f.type === "signature" ? f.type : null;
                return (
                  <div
                    key={`${f.name}-${wi}`}
                    data-testid="existing-field"
                    className="absolute"
                    style={{ left: wd.box.left * scale, top: wd.box.top * scale, width: wd.box.width * scale, height: wd.box.height * scale, zIndex: 5 }}
                  >
                    {kind ? (
                      <FieldControl
                        kind={kind}
                        label={`Existing field ${f.name}${wd.option ? `: ${wd.option}` : ""}`}
                        value={value}
                        radioChecked={f.type === "radio" ? value === wd.option : undefined}
                        onChange={(v) => api.setExistingValue(f.name, f.type === "radio" ? (wd.option ?? "") : v)}
                        scale={scale}
                        options={f.options}
                        multiSelect={f.multiSelect}
                        maxLength={f.maxLength}
                        readOnly={f.readOnly}
                        required={f.required}
                        background="rgb(255 251 235 / 0.85)"
                        border="#d97706"
                      />
                    ) : (
                      <div className="h-full w-full border border-dashed border-amber-600 bg-amber-50/70" title={`Existing ${f.type} field "${f.name}"`} />
                    )}
                    {design && wi === 0 && (
                      <span className="pointer-events-none absolute -top-4 left-0 whitespace-nowrap rounded bg-amber-600 px-1 text-[9px] font-bold uppercase leading-4 text-white">Existing</span>
                    )}
                  </div>
                );
              }),
          )}
          {editable.map((l, i) => {
            const b = lineBox(l);
            return (
              <button
                key={`${i}-${l.left}-${l.baseline}`}
                type="button"
                data-testid="existing-text"
                aria-label={`Change the text “${l.text}”`}
                title="Click to change or erase this text"
                onClick={() => replaceLine(l)}
                className="absolute rounded-sm bg-amber-300/15 outline outline-1 outline-amber-500/70 hover:bg-amber-300/40 focus-visible:bg-amber-300/40"
                style={{ left: b.left * scale, top: b.top * scale, width: b.width * scale, height: b.height * scale, zIndex: 4 }}
              />
            );
          })}
          {els.map((el) => (
            <ElementBox
              key={el.id}
              el={el}
              scale={scale}
              page={page}
              others={els.filter((o) => o.id !== el.id)}
              mode={s.mode}
              selected={s.selectedId === el.id}
              grid={s.grid}
              images={s.images}
              autoFocus={focusId === el.id}
              onFocused={onFocused}
              previewValue={s.previewValues[el.type === "radio" ? `radio:${el.group}` : el.id]}
              onSelect={() => design && s.selectedId !== el.id && api.set({ selectedId: el.id })}
              onChange={(patch, key) => api.updateEl(el.id, patch, key)}
              onPreviewChange={(v) => api.set({ previewValues: { ...s.previewValues, [el.type === "radio" ? `radio:${el.group}` : el.id]: v } })}
              onRadioSelect={() => api.selectRadio(el.id)}
              onRemove={() => api.removeEl(el.id)}
              onGuides={setGuides}
            />
          ))}
          {drag && (() => {
            const b = dragBox({ x: drag.x0, y: drag.y0 }, { x: drag.x1, y: drag.y1 });
            return (
              tool === "highlight" ? (
                <div
                  data-testid="highlight-preview"
                  className="pointer-events-none absolute"
                  style={{ left: b.left * scale, top: b.top * scale, width: b.width * scale, height: b.height * scale, zIndex: 30, background: s.highlightColor, opacity: HIGHLIGHT_OPACITY, mixBlendMode: "multiply" }}
                />
              ) : (
                <div
                  data-testid="erase-preview"
                  className="pointer-events-none absolute border-2 border-dashed border-rose-500 bg-white/80"
                  style={{ left: b.left * scale, top: b.top * scale, width: b.width * scale, height: b.height * scale, zIndex: 30 }}
                />
              )
            );
          })()}
          {guides?.x.map((x, i) => <div key={`gx${i}`} className="pointer-events-none absolute top-0 h-full w-px bg-fuchsia-500" style={{ left: x * scale }} />)}
          {guides?.y.map((y, i) => <div key={`gy${i}`} className="pointer-events-none absolute left-0 h-px w-full bg-fuchsia-500" style={{ top: y * scale }} />)}
        </div>
      </div>
      {design && tool !== "select" && (
        <p className="sr-only" aria-live="polite">
          {tool === "edit-text"
            ? page.kind === "pdf"
              ? `Page ${index + 1}: ${editable.length} lines of text you can change.`
              : ""
            : tool === "erase"
              ? `Page ${index + 1}: drag over anything on the page to erase it.`
              : tool === "highlight"
                ? `Page ${index + 1}: drag over the words you want to highlight.`
              : `Click on page ${index + 1} to place the ${TYPE_LABEL[tool].toLowerCase()}.`}
        </p>
      )}
    </section>
  );
}
