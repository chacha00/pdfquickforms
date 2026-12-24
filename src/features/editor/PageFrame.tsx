import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { PageBackground } from "../../components/canvas/PageBackground";
import { FieldControl } from "../../components/fields/FieldControl";
import { TYPE_LABEL, createElement, type El, type ElementType, type PageModel } from "../../lib/forms/model";
import { visibleTextLines, type TextLine } from "./pageText";
import { inkFromStroke, svgPath, type Pt } from "../../lib/forms/ink";
import { pageNumberAnchor, pageNumberText } from "../../lib/forms/pageNumbers";
import { boxesOverlap, fromView, pageView, toView } from "../../lib/forms/pageView";
import { coverColor, dragBox, edgePoints, sampleImage } from "./erase";
import { HIGHLIGHT_OPACITY } from "../../lib/forms/highlight";
import type { Guides } from "../../lib/forms/snap";
import type { ExistingField, FieldValue } from "../../lib/pdf/forms/inspect";
import { ElementBox } from "./ElementBox";
import type { EditorApi, Tool } from "./useEditor";

export const TOOL_MIME = "application/x-pdfquick-tool";

const lineCache = new WeakMap<PDFDocumentProxy, WeakMap<PageModel, Promise<TextLine[]>>>();
function cachedLines(pdf: PDFDocumentProxy, page: PageModel): Promise<TextLine[]> {
  let m = lineCache.get(pdf);
  if (!m) lineCache.set(pdf, (m = new WeakMap()));
  let p = m.get(page);
  if (!p) m.set(page, (p = visibleTextLines(pdf, page).catch(() => [])));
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
  onCropArea,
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
  /** The Crop tool was dragged over this part of the page. */
  onCropArea: (index: number, area: { left: number; top: number; width: number; height: number }) => void;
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
    void cachedLines(pdf, page).then((l) => live && setLines(l));
    return () => {
      live = false;
    };
  }, [editingText, pdf, page]);
  const erasing = design && tool === "erase";
  /** Eraser, Highlight, Crop and Draw all work by dragging over the page. */
  const dragTool = erasing || (design && (tool === "highlight" || tool === "crop" || tool === "ink"));
  const [stroke, setStroke] = useState<Pt[] | null>(null);
  const view = pageView(page);
  const numbering = doc.pageNumbers;
  const numberText = numbering ? pageNumberText(numbering, index, total) : null;
  const number = numbering && numberText ? { ...numbering, ...pageNumberAnchor(numbering, page), text: numberText } : null;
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
    const background = coverColor(
      sampleImage(
        img,
        edgePoints(box, page.width, page.height).map((p) => {
          const b = fromView(page, { left: p.x, top: p.y, width: 0, height: 0 });
          return { x: b.left, y: b.top };
        }),
        view.base.width,
      ),
    );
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

  function finishStroke(pts: Pt[]) {
    const line = inkFromStroke(pts, s.inkWidth, page);
    const el = { ...createElement("ink", page.id, { x: 0, y: 0 }, { elements: [] }), ...line, color: s.inkColor, borderWidth: s.inkWidth };
    api.addElements([el], el.id);
    api.set({ tool: "ink", selectedId: null }); // keep drawing until the person picks another tool
  }

  function placeText(x: number, y: number) {
    const el = api.addElement("paragraph", page.id, { x, y }, { value: "", width: 220, height: 18, top: y - 9, fontSize: 12 });
    if (el) onPlaced(el);
  }

  function place(type: ElementType, clientX: number, clientY: number, rect: DOMRect) {
    const el = api.addElement(type, page.id, { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale });
    if (el) onPlaced(el);
  }

  return (
    <section aria-label={`Page ${index + 1} of ${total}`} className="mx-auto" style={{ width: w }} data-page-index={index}>
      <div ref={frameRef} className="relative bg-white shadow-lift ring-1 ring-slate-300" style={{ width: w, height: h }}>
        {view.changed ? (
          <div className="absolute inset-0 overflow-hidden">
            <div
              className="absolute left-0 top-0 origin-top-left"
              style={{
                width: view.base.width * scale,
                height: view.base.height * scale,
                transform: `translate(${view.turn === 90 || view.turn === 180 ? w : 0}px, ${view.turn === 180 || view.turn === 270 ? h : 0}px) rotate(${view.turn}deg) translate(${-view.crop.left * scale}px, ${-view.crop.top * scale}px)`,
              }}
            >
              <PageBackground doc={pdf} index={page.kind === "pdf" ? page.index : null} width={view.base.width * scale} height={view.base.height * scale} />
            </div>
          </div>
        ) : (
          <PageBackground doc={page.kind === "pdf" ? pdf : null} index={page.kind === "pdf" ? page.index : null} width={w} height={h} />
        )}
        <div
          data-testid={`page-surface-${index + 1}`}
          className={`absolute inset-0 ${design && tool !== "select" && tool !== "edit-text" ? "cursor-crosshair" : ""} ${dragTool ? "touch-none" : ""}`}
          onPointerDown={(e) => {
            if (e.target !== e.currentTarget || !design) return;
            if (tool === "select") return api.set({ selectedId: null });
            if (tool === "edit-text" || tool === "erase" || tool === "crop" || dragTool) return;
            e.preventDefault(); // keep focus on the field we're about to create
            if (tool === "add-text") {
              const p = toPage(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
              return placeText(p.x, p.y);
            }
            place(tool, e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
          }}
          onPointerDownCapture={(e) => {
            // While erasing or highlighting, a drag can start anywhere, even on top of a box already placed.
            if (dragTool && e.button === 0) {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              const p = toPage(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
              if (tool === "ink") setStroke([[p.x, p.y]]);
              else setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
            }
          }}
          onPointerMove={(e) => {
            if (stroke) {
              const rect = e.currentTarget.getBoundingClientRect();
              // Fast strokes: use every point the pointer passed through, not just the last one.
              const moves = e.nativeEvent.getCoalescedEvents?.() ?? [];
              const pts = (moves.length ? moves : [e.nativeEvent]).map((m): Pt => {
                const p = toPage(m.clientX, m.clientY, rect);
                return [p.x, p.y];
              });
              return setStroke((old) => old && [...old, ...pts]);
            }
            if (!drag) return;
            const p = toPage(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
            setDrag({ ...drag, x1: p.x, y1: p.y });
          }}
          onPointerUp={(e) => {
            if (stroke) {
              setStroke(null);
              return finishStroke(stroke);
            }
            if (!drag) return;
            const p = toPage(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
            setDrag(null);
            const done = { ...drag, x1: p.x, y1: p.y };
            if (tool === "highlight") finishHighlight(done);
            else if (tool === "crop") {
              const area = dragBox({ x: done.x0, y: done.y0 }, { x: done.x1, y: done.y1 });
              if (area.width >= 5 && area.height >= 5) onCropArea(index, area);
            }
            else finishErase(done);
          }}
          onPointerCancel={() => {
            setDrag(null);
            setStroke(null);
          }}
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
              .map((wd) => ({ ...wd, box: toView(page, wd.box) }))
              .filter((wd) => !view.changed || boxesOverlap(wd.box, { left: 0, top: 0, width: page.width, height: page.height }))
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
              tool === "crop" ? (
                <div
                  data-testid="crop-preview"
                  className="pointer-events-none absolute border-2 border-primary"
                  style={{ left: b.left * scale, top: b.top * scale, width: b.width * scale, height: b.height * scale, zIndex: 40, boxShadow: "0 0 0 9999px rgb(15 23 42 / 0.45)", clipPath: `inset(${-b.top * scale}px ${-(page.width - b.left - b.width) * scale}px ${-(page.height - b.top - b.height) * scale}px ${-b.left * scale}px)` }}
                />
              ) : tool === "highlight" ? (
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
          {stroke && (
            <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${page.width} ${page.height}`} style={{ zIndex: 40 }} aria-hidden>
              <path d={svgPath(stroke)} fill="none" stroke={s.inkColor} strokeWidth={s.inkWidth} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {number && (
            <span
              data-testid="page-number"
              className="pointer-events-none absolute whitespace-nowrap leading-none"
              style={{
                left: number.x * scale,
                top: (number.y - number.size * 0.8) * scale,
                fontSize: number.size * scale,
                color: number.color,
                fontFamily: "Helvetica, Arial, sans-serif",
                transform: number.align === "center" ? "translateX(-50%)" : number.align === "right" ? "translateX(-100%)" : undefined,
                zIndex: 6,
              }}
            >
              {number.text}
            </span>
          )}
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
              : tool === "ink"
                ? `Page ${index + 1}: drag to draw.`
              : tool === "crop"
                ? `Page ${index + 1}: drag over the part of the page to keep.`
              : tool === "add-text"
                ? `Click on page ${index + 1} to type text there.`
              : `Click on page ${index + 1} to place the ${TYPE_LABEL[tool].toLowerCase()}.`}
        </p>
      )}
    </section>
  );
}
