// Small helpers for the page.

export function get<T extends Element = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`There's no #${id}`);
  return found as unknown as T;
}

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

export const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** Tells whether an element can be seen right now, in a tab that can be seen. */
export function whileSeen(element: Element, tell: (seen: boolean) => void) {
  let near = false, was: boolean | null = null;
  const look = () => {
    const seen = near && !document.hidden;
    if (seen !== was) tell(was = seen);
  };
  new IntersectionObserver((entries) => { near = entries.at(-1)!.isIntersecting; look(); }).observe(element);
  document.addEventListener("visibilitychange", look);
}

/** Round on one laptop, square on the other one. */
export function lampClass(on: string, state: string): string {
  return `lamp ${on === "" ? "" : on === "cachyos" ? "round" : "square"} ${state}`;
}
