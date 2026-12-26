// Opens the page at many widths, in both lights, and reports what a visitor would run
// into: sideways scrolling, blocked or missing files, text that's cut off, on top of other
// text or hard to read, targets that are too small, and errors.
import { sleep } from "./firefox.mjs";

const sizes = [[320, 640], [360, 740], [375, 667], [390, 844], [430, 932], [600, 900], [768, 1024], [1024, 768], [1280, 720], [1440, 900], [1920, 1080]];

// Runs in the page before anything else.
function watch() {
  window.blocked = [];
  addEventListener("securitypolicyviolation", (e) => window.blocked.push(`blocked: ${e.violatedDirective} ${e.blockedURI}`), true);
  addEventListener("error", (e) => window.blocked.push(`error: ${e.message ?? e.target?.src}`), true);
  addEventListener("unhandledrejection", (e) => window.blocked.push(`rejected: ${e.reason}`));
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
  for (const e of document.querySelectorAll("[aria-labelledby], label[for]")) if (!document.getElementById(e.getAttribute("aria-labelledby") ?? e.htmlFor)) problems.push(`${name(e)} has no label`);
  const levels = [...document.querySelectorAll("h1, h2, h3")].map((h) => +h.tagName[1]);
  if (levels.some((n, i) => i && n > levels[i - 1] + 1)) problems.push("a heading skips a level");

  for (const e of document.querySelectorAll("a, button, input, summary")) {
    if (!e.checkVisibility() || e.matches(".unseen, .keys input, #selector input, .skip")) continue;
    const { width, height } = e.getBoundingClientRect();
    if ((width < 24 || height < 24) && !e.closest("p, dd, li, .nameplate") && !e.matches("[type=range]")) problems.push(`small target ${name(e)}, ${Math.round(width)}×${Math.round(height)}`);
    if (!(e.textContent.trim() || e.ariaLabel || e.labels?.length)) problems.push(`${name(e)} has no name`);
  }

  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const pixel = (color) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data]; };
  const brightness = (color) => {
    const [r, g, b] = color.map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  // Every color that a background can have, also those of its gradients. Round ones at a
  // place of their own are holes and rivets, which no text is on.
  const colors = (e) => {
    const style = getComputedStyle(e), layers = style.backgroundImage.split(/,\s*(?=[a-z-]+gradient\(|url\()/).filter((layer) => !layer.startsWith("radial-gradient(circle at"));
    const found = layers.join().match(/(rgba?|color|oklch|oklab)\([^)]*\)/g) ?? [];
    return [style.backgroundColor, ...found].map(pixel).filter((c) => c[3] > 200);
  };
  const seen = new Set(), texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const text = texts.currentNode.data.trim(), e = texts.currentNode.parentElement;
    if (!text || e.closest(".unseen, .skip, script") || !e.checkVisibility({ opacityProperty: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(texts.currentNode);
    for (let box = e; box && box !== document.body; box = box.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(box);
      if (overflowX === "visible" && overflowY === "visible" || box.scrollWidth > box.clientWidth && /auto|scroll/.test(overflowX)) continue;
      const outer = box.getBoundingClientRect();
      if ([...range.getClientRects()].some((r) => r.width && r.right > outer.right + 1.5)) problems.push(`"${text.slice(0, 30)}" is cut off in ${name(box)}`);
      break;
    }
    if (e.closest("svg")) continue;
    let behind = [];
    for (let b = e; b && !behind.length; b = b.parentElement) behind = colors(b);
    const ink = brightness(pixel(getComputedStyle(e).color));
    const worst = Math.min(...(behind.length ? behind : [[255, 255, 255]]).map((c) => { const b = brightness(c); return (Math.max(ink, b) + 0.05) / (Math.min(ink, b) + 0.05); }));
    const size = parseFloat(getComputedStyle(e).fontSize), key = name(e);
    if (worst < (size >= 24 ? 3 : 4.5) && !seen.has(key)) { seen.add(key); problems.push(`contrast ${worst.toFixed(1)}: "${text.slice(0, 24)}" in ${key}`); }
    if (size < 11) problems.push(`tiny text, ${size}px: "${text.slice(0, 24)}"`);
  }
  // Lines of text that run into each other.
  const lines = [];
  for (const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); texts.nextNode();) {
    const text = texts.currentNode, e = text.parentElement;
    if (!text.data.trim() || e.closest(".unseen, .skip, script") || !e.checkVisibility({ opacityProperty: true })) continue;
    // What's stuck to the screen lies on top of the rest on purpose.
    let stuck = false;
    for (let b = e; b && !stuck; b = b.parentElement) stuck = /sticky|fixed/.test(getComputedStyle(b).position);
    if (stuck) continue;
    const range = document.createRange();
    range.selectNodeContents(text);
    for (const { left, right, top, bottom } of range.getClientRects()) {
      // Only the middle of a line counts, because most letters don't fill it.
      const slack = (bottom - top) * 0.22;
      if (right - left > 1) lines.push({ text, left, right, top: top + slack, bottom: bottom - slack });
    }
  }
  lines.sort((a, b) => a.top - b.top);
  for (const [i, a] of lines.entries()) {
    for (let j = i + 1; j < lines.length && lines[j].top < a.bottom; j++) {
      const b = lines[j];
      if (a.text !== b.text && a.left < b.right - 1 && b.left < a.right - 1) problems.push(`"${a.text.data.trim().slice(0, 24)}" runs into "${b.text.data.trim().slice(0, 24)}"`);
    }
  }
  return [...new Set(problems)];
}

/** Makes a window narrower bit by bit, with everything open that can be, and returns the widths at which something sticks out. */
async function shrink(tab) {
  const found = [];
  await tab.until(() => /lamps are on/.test(document.querySelector("#map-count").textContent));
  await tab.run(() => { for (const d of document.querySelectorAll("details")) d.open = true; });
  for (let width = 1600; width >= 320; width -= 16) {
    await tab.resize(width, 900);
    await sleep(60);
    const wide = await tab.run(() => document.documentElement.scrollWidth > innerWidth && document.documentElement.scrollWidth);
    if (wide) found.push(`${wide}px in ${width}px`);
  }
  return found;
}

export default async function ({ open, start, expect, picture }) {
  const [browser, { address }] = await Promise.all([open(), start()]);
  const narrower = async () => {
    const tab = await browser.open(1600, 900);
    await tab.go(address);
    expect("widths with sideways scrolling", await shrink(tab), []);
    await tab.close();
  };
  await Promise.all([narrower(), ...[0, 1, 2, 3, 4].map(async (worker) => {
    for (const [i, [width, height]] of sizes.entries()) {
      if (i % 5 !== worker) continue;
      const tab = await browser.open(width, height);
      await tab.before(watch);
      await tab.go(address);
      await sleep(900);
      for (const light of ["on", "off"]) {
        await tab.run((light) => { document.documentElement.dataset.light = light; }, light);
        await sleep(300);
        expect(`problems at ${width}×${height} with the light ${light}`, await tab.run(inspect), []);
        await picture(tab, `${width}-${light}`, "document");
      }
      await tab.close(); // A browser has only so many lines to one server.
    }
  })]);
}
