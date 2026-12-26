// Chooses every part of the map at many widths, and checks that there's a line to
// everything it may talk to, and from everything that may talk to it.
//
//   node web/checks/map.mjs [http://localhost:8080]
import { openFirefox, sleep } from "./firefox.mjs";

const site = process.argv[2] ?? "http://localhost:8080";
const widths = [320, 360, 375, 390, 412, 430, 480, 540, 600, 700, 768, 820, 912, 1024, 1056, 1200, 1280, 1440, 1920];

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

const browser = await openFirefox({});
let bad = 0;
try {
  await Promise.all([0, 1, 2, 3].map(async (worker) => {
    for (const [i, width] of widths.entries()) {
      if (i % 4 !== worker) continue;
      const tab = await browser.open(width, 800);
      await tab.go(site);
      await sleep(400);
      const found = await tab.run(missing);
      bad += found.length;
      console.log(`${width}: ${found.length ? "" : "every line is there"}`);
      for (const f of found) console.log(`  ${f}`);
    }
  }));
} finally {
  await browser.close();
}
process.exitCode = bad ? 1 : 0;
