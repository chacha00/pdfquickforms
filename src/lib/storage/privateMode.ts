/**
 * "Don't save anything on this device" — for shared or work computers.
 *
 * When on, saving projects is blocked at the storage layer (not just hidden in
 * the UI), so a form and its answers only ever exist in the open tab's memory
 * and are gone when the tab closes. The setting itself is a single flag with no
 * document data in it.
 */
const KEY = "pdfquick-forms:no-local-save";

export function isNoLocalSave(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

const listeners = new Set<(on: boolean) => void>();

export function setNoLocalSave(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: nothing can be saved anyway */
  }
  listeners.forEach((l) => l(on));
}

export function onNoLocalSave(fn: (on: boolean) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
