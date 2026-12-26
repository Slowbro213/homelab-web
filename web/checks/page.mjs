// Opens the page at many sizes, and reports what a visitor would run into: sideways
// scrolling, blocked or missing files, text that's cut off, on top of other text or hard
// to read, targets that are too small, and errors.
import { settle } from "./homelab.mjs";

const sizes = [[320, 640], [360, 740], [375, 667], [390, 844], [430, 932], [600, 900], [640, 360], [740, 360], [768, 1024], [852, 393], [1024, 768], [1280, 720], [1440, 900], [1920, 1080], [2560, 1440]];

// Runs in the page before anything else.
function watch() {
  window.blocked = [];
  addEventListener("securitypolicyviolation", (e) => window.blocked.push(`blocked: ${e.violatedDirective} ${e.blockedURI}`), true);
  addEventListener("error", (e) => window.blocked.push(`error: ${e.message ?? e.target?.src}`), true);
  addEventListener("unhandledrejection", (e) => window.blocked.push(`rejected: ${e.reason}`));
}

/** Runs in the page: goes past everything, so that all of it is there, and opens what can be opened. */
async function unfold() {
  document.documentElement.style.scrollBehavior = "auto";
  const wait = (ms) => new Promise((next) => setTimeout(next, ms));
  for (const chapter of document.querySelectorAll("[data-scene]")) { chapter.scrollIntoView(); await wait(150); }
  document.querySelector("#measure").click();
  while (document.querySelector("#measure").textContent !== "Again") await wait(50);
  for (const input of document.querySelectorAll("#wishes input")) input.click();
  document.querySelector("#wishes button").click();
  while (!document.querySelector("#verdict li")) await wait(50);
  for (const details of document.querySelectorAll("details")) { details.removeAttribute("name"); details.open = true; }
}

// Runs in the finished page and returns a list of problems.
function inspect() {
  const problems = [...window.blocked], root = document.documentElement;
  const name = (e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ""}${typeof e.className === "string" && e.className ? `.${e.className.trim().replaceAll(/\s+/g, ".")}` : ""}`;
  if (root.scrollWidth > innerWidth) problems.push(`scrolls sideways, ${root.scrollWidth}px wide`);
  if (document.querySelectorAll("h1").length !== 1) problems.push("should have one h1");
  const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) problems.push(`id "${id}" is used twice`);
  for (const a of document.querySelectorAll('a[href^="#"]')) if (!document.getElementById(a.hash.slice(1))) problems.push(`${a.hash} leads nowhere`);
  for (const b of document.querySelectorAll("[popovertarget]")) if (!document.getElementById(b.getAttribute("popovertarget"))) problems.push(`"${b.textContent}" opens nothing`);
  const levels = [...document.querySelectorAll("main :is(h1, h2, h3, h4)")].map((h) => +h.tagName[1]);
  if (levels.some((n, i) => i && n > levels[i - 1] + 1)) problems.push("a heading skips a level");
  if (/[\u2013\u2014]/.test(document.body.textContent)) problems.push("a long dash");

  for (const e of document.querySelectorAll("a, button, input, summary")) {
    if (!e.checkVisibility() || e.matches(".skip")) continue;
    const { width, height } = e.getBoundingClientRect();
    // A link in a sentence is as high as its line.
    if ((width < 24 || height < 24) && !(e.matches("a") && getComputedStyle(e).display === "inline")) problems.push(`small target ${name(e)}, ${Math.round(width)}×${Math.round(height)}`);
    if (!(e.textContent.trim() || e.ariaLabel || e.labels?.length)) problems.push(`${name(e)} has no name`);
    if (e.matches(".key, .pulls button") && height > 62) problems.push(`"${e.textContent}" needs more than one line`);
  }

  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const pixel = (color) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data]; };
  const brightness = (color) => {
    const [r, g, b] = color.map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  // Every color that a background can have, also those of its gradients.
  const colors = (e) => {
    const { backgroundColor, backgroundImage, backgroundSize } = getComputedStyle(e), found = /px/.test(backgroundSize) ? [] : backgroundImage.match(/(rgba?|color|oklch|oklab)\([^)]*\)/g) ?? [];
    return [backgroundColor, ...found].map(pixel).filter((c) => c[3] > 200);
  };
  const seen = new Set(), lines = [];
  for (const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); texts.nextNode();) {
    const node = texts.currentNode, text = node.data.trim(), e = node.parentElement;
    if (!text || e.closest(".skip, script, noscript") || !e.checkVisibility({ opacityProperty: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const boxes = [...range.getClientRects()];
    for (let box = e; box && box !== document.body; box = box.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(box);
      if (overflowX === "visible" && overflowY === "visible" || box.scrollWidth > box.clientWidth && /auto|scroll/.test(overflowX)) continue;
      const outer = box.getBoundingClientRect();
      if (boxes.some((r) => r.width && r.right > outer.right + 1.5)) problems.push(`"${text.slice(0, 30)}" is cut off in ${name(box)}`);
      break;
    }
    let behind = [], stuck = false;
    for (let b = e; b; b = b.parentElement) {
      if (!behind.length) behind = colors(b);
      // What's stuck to the screen lies on top of the rest on purpose.
      stuck ||= /sticky|fixed/.test(getComputedStyle(b).position);
    }
    const ink = brightness(pixel(getComputedStyle(e).color));
    const worst = Math.min(...(behind.length ? behind : [[255, 255, 255]]).map((c) => { const b = brightness(c); return (Math.max(ink, b) + 0.05) / (Math.min(ink, b) + 0.05); }));
    const size = parseFloat(getComputedStyle(e).fontSize), key = name(e);
    if (worst < (size >= 24 ? 3 : 4.5) && !seen.has(key)) { seen.add(key); problems.push(`contrast ${worst.toFixed(1)}: "${text.slice(0, 24)}" in ${key}`); }
    if (size < 13) problems.push(`tiny text, ${size}px: "${text.slice(0, 24)}"`);
    // Only the middle of a line counts, because most letters don't fill it.
    if (!stuck) for (const { left, right, top, bottom } of boxes) if (right - left > 1) lines.push({ text, node, left, right, top: top + (bottom - top) * 0.22, bottom: bottom - (bottom - top) * 0.22 });
  }
  lines.sort((a, b) => a.top - b.top);
  for (const [i, a] of lines.entries()) {
    for (const b of lines.slice(i + 1)) {
      if (b.top >= a.bottom) break;
      if (a.node !== b.node && a.left < b.right - 1 && b.left < a.right - 1) problems.push(`"${a.text.slice(0, 24)}" runs into "${b.text.slice(0, 24)}"`);
    }
  }
  return [...new Set(problems)];
}

export default async function ({ open, start, expect, picture }) {
  const [browser, ...homelabs] = await Promise.all([open(), ...Array.from({ length: 8 }, () => start())]);
  /** Makes a window narrower bit by bit, with everything open, and looks whether something sticks out. */
  const narrower = async () => {
    const tab = await browser.open(1600, 900), found = [];
    await settle(tab, homelabs[0].address);
    await tab.run(unfold);
    for (let width = 1600; width >= 320; width -= 16) {
      await tab.resize(width, 900);
      const wide = await tab.run(async () => { await new Promise((next) => setTimeout(next, 30)); return document.documentElement.scrollWidth > innerWidth && document.documentElement.scrollWidth; });
      if (wide) found.push(`${wide}px in ${width}px`);
    }
    expect("widths with sideways scrolling", found, []);
    await tab.close();
  };
  await Promise.all([narrower(), ...homelabs.map(async ({ address }, worker) => {
    for (const [i, [width, height]] of sizes.entries()) {
      if (i % homelabs.length !== worker) continue;
      const tab = await browser.open(width, height), size = `${width}×${height}`;
      await tab.before(watch);
      await settle(tab, address);
      expect(`${size}: the beginning fits on the screen`, await tab.run(() => [document.querySelector(".start .key.plain").getBoundingClientRect().bottom < innerHeight, document.querySelector("h1").getClientRects()[0].height / parseFloat(getComputedStyle(document.querySelector("h1")).lineHeight) < 2.5]), [true, true]);
      await tab.run(unfold);
      expect(`${size}: problems`, await tab.run(inspect), []);
      await picture(tab, `${width}`, "document");
      await tab.close(); // A browser has only so many lines to one server.
    }
  })]);
}
