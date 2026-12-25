// Counters with a drum for every digit, like those in old meters.
import { calm, make } from "./dom.ts";

/** Shows a number. Its element says how many drums there are, and `null` leaves them blank. */
export function roll(element: HTMLElement, number: number | null) {
  const count = Number(element.dataset.drums ?? 4);
  const text = number === null ? "-".repeat(count) : `${Math.min(Math.round(number), 10 ** count - 1)}`.padStart(count, "0");
  element.setAttribute("aria-label", number === null ? "unknown" : `${Math.round(number)}`);
  while (element.children.length < count) element.append(make("b"));
  for (const [i, digit] of [...text].entries()) {
    const drum = element.children[i] as HTMLElement;
    if (drum.textContent === digit) continue;
    const first = drum.textContent === "";
    drum.textContent = digit;
    if (!calm.matches && !first) drum.animate({ translate: ["0 60%", "0 0"], opacity: [0.2, 1] }, { duration: 220, easing: "ease-out" });
  }
}
