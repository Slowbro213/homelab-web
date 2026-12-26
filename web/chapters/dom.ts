// Small helpers for the page.

export function get<T extends Element = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`There's no #${id}`);
  return found as unknown as T;
}

export const all = <T extends Element = HTMLElement>(selector: string, from: ParentNode = document) => [...from.querySelectorAll<T>(selector)];

/** Makes an element. A string is text, never HTML. */
export function make<K extends keyof HTMLElementTagNameMap>(tag: K, name = "", ...inside: (string | Node)[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (name) element.className = name;
  element.append(...inside);
  return element;
}

/** Changes a text only if it's another one, so screen readers don't repeat it. */
export function say(element: Element, text: string) {
  if (element.textContent !== text) element.textContent = text;
}

export const words = (text = "") => text.split(" ").filter(Boolean);

export const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** Whether the drawing is next to the text and not above it, also on a phone that's held sideways. The styles ask the same. */
export const wide = matchMedia("(min-width: 900px), (min-width: 640px) and (max-height: 520px)");
