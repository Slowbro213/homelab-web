// Chooses every part of the map at many widths, and checks that there's a line to
// everything it may talk to, and from everything that may talk to it.
import { sleep } from "./firefox.mjs";

const widths = [320, 360, 375, 390, 412, 430, 448, 480, 496, 540, 600, 700, 768, 820, 912, 1024, 1056, 1200, 1232, 1248, 1280, 1440, 1920];

/** Runs in the page: chooses each part, and returns those with too few lines. */
function missing() {
  const parts = [...document.querySelectorAll("#wall .part")], found = [], words = (text) => (text ?? "").split(" ").filter(Boolean);
  for (const part of parts) {
    const link = part.querySelector("a"), id = part.dataset.part;
    if (link.getAttribute("aria-current") !== "true") link.click();
    const out = words(part.dataset.asks).length, into = parts.filter((p) => words(p.dataset.asks).includes(id)).length;
    const drawn = (name) => document.querySelectorAll(`#lines .${name}:not(.head)`).length;
    if (drawn("out") !== out || drawn("in") !== into) found.push(`${id}: ${drawn("out")} of ${out} out, ${drawn("in")} of ${into} in`);
  }
  return found;
}

export default async function ({ open, start, expect }) {
  const [browser, { address }] = await Promise.all([open(), start()]);
  await Promise.all([0, 1, 2, 3].map(async (worker) => {
    for (const [i, width] of widths.entries()) {
      if (i % 4 !== worker) continue;
      const tab = await browser.open(width, 800);
      await tab.go(address);
      await sleep(400);
      expect(`missing lines at ${width}px`, await tab.run(missing), []);
      await tab.close(); // A browser has only so many lines to one server.
    }
  }));
}
