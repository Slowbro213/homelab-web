// Taps on everything in the drawing, turns it, and opens every card.
import { settle, still } from "./homelab.mjs";

const sizes = [[320, 640], [390, 844], [852, 393], [1440, 900]];

/** Runs in the page: goes to where the names of a chapter's parts are, and returns the parts. */
function names(id) {
  const chips = document.querySelector(`#${id} > .chips`);
  document.documentElement.style.scrollBehavior = "auto";
  chips.scrollIntoView({ block: "center" });
  // One of them has no number, because it isn't drawn.
  return [...chips.querySelectorAll("button")].map((b) => ({ id: b.dataset.part, drawn: b.querySelector("span")?.textContent !== "" }));
}

/** Runs in the page: taps on the drawing in many places. Returns what that opens, and where. */
function everywhere() {
  const canvas = document.querySelector("#model"), box = canvas.getBoundingClientRect(), found = {}, before = Element.prototype.scrollIntoView;
  let here;
  // A tap on a laptop goes to its chapter, and that's too far away for now.
  Element.prototype.scrollIntoView = function () { found[this.id] ??= here; };
  for (const type of ["pointerdown", "pointerup"]) canvas.dispatchEvent(new PointerEvent(type));
  for (let y = Math.max(0, box.top) + 4; y < Math.min(innerHeight, box.bottom); y += 10) {
    for (let x = Math.max(0, box.left) + 4; x < box.right; x += 10) {
      if (document.elementFromPoint(x, y) !== canvas) continue;
      here = [x, y];
      canvas.dispatchEvent(new MouseEvent("click", { clientX: x, clientY: y }));
      const card = document.querySelector(".card:popover-open");
      if (!card) continue;
      found[card.dataset.part] ??= here;
      card.hidePopover();
    }
  }
  Element.prototype.scrollIntoView = before;
  return found;
}

/** Runs in the page: opens cards like somebody who has just read their names in the text, and returns what's wrong with them. */
async function cards(ids) {
  const problems = [], stage = document.querySelector("#stage").getBoundingClientRect();
  for (const id of ids) {
    const card = document.getElementById(`part-${id}`), close = card.querySelector(".close"), x = close.getBoundingClientRect();
    document.querySelector(`.chips [data-part="${id}"]`).click();
    for (const animation of card.getAnimations()) animation.finish();
    const { left, right, top, bottom } = card.getBoundingClientRect(), key = close.getBoundingClientRect();
    if (!card.matches(":popover-open")) problems.push(`${id} doesn't open`);
    // On a phone, a card ends one pixel below it, see cards.css.
    if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight + 1) problems.push(`${id} sticks out of the screen`);
    if (card.scrollWidth > card.clientWidth) problems.push(`${id} can be scrolled sideways`);
    if (Math.min(right, stage.right) - Math.max(left, stage.left) > 2 && Math.min(bottom, stage.bottom) - Math.max(top, stage.top) > 2) problems.push(`${id} covers the drawing`);
    if (document.elementFromPoint(key.x + key.width / 2, key.y + key.height / 2) !== close) problems.push(`${id} can't be closed`);
    if (!card.querySelector(".where")?.textContent && !("outside" in card.dataset)) problems.push(`${id} doesn't say where it is`);
    close.click();
    if (card.matches(":popover-open")) problems.push(`${id} doesn't close`);
    await new Promise((next) => setTimeout(next));
  }
  return problems;
}

const state = () => ({ open: document.querySelector(".card:popover-open")?.dataset.part ?? "", chips: [...document.querySelectorAll('.chips [aria-expanded="true"]')].map((c) => c.dataset.part) });
const nothing = { open: "", chips: [] };

export default async function ({ visitor, start, expect, picture }) {
  const { address } = await start();
  await Promise.all(sizes.map(([width, height]) => visitor(width, height, async (tab) => {
    const size = `${width}×${height}`, go = async (id) => {
      const parts = await tab.run(names, id);
      // Questions are always on their way to Cloudflare, so nothing stands still there.
      if (id === "cloudflare") await tab.run(() => new Promise((next) => setTimeout(next, 900))); else await still(tab);
      return parts;
    };
    await settle(tab, address);
    const chapters = await tab.run(() => [...document.querySelectorAll("section:has(> .chips)")].map((s) => s.id));
    expect(`${size}: chapters with parts`, chapters.length, 7);
    for (const id of chapters) {
      const parts = await go(id), found = await tab.run(everywhere);
      expect(`${size}: what's drawn at #${id} and can't be tapped`, parts.filter((p) => p.drawn && !found[p.id]).map((p) => p.id), []);
      expect(`${size}: cards at #${id}`, await tab.run(cards, parts.map((p) => p.id)), []);
    }

    // One by hand: it opens, it closes, and turning the drawing isn't a tap.
    await go("keep");
    const [x, y] = (await tab.run(everywhere)).longhorn;
    await tab.click(x, y);
    expect(`${size}: after a tap`, await tab.run(state), { open: "longhorn", chips: ["longhorn"] });
    await still(tab);
    await picture(tab, `${width}`);
    await tab.click(...await tab.run(() => { const { left, top, width } = document.querySelector("#model").getBoundingClientRect(); return [left + width / 2, Math.max(0, top) + 6]; }));
    expect(`${size}: after a tap on nothing`, await tab.run(state), nothing);
    await still(tab);
    const before = await tab.run(everywhere);
    await tab.drag(x, y, x + 90, y);
    expect(`${size}: after a drag`, await tab.run(state), nothing);
    await still(tab);
    const after = await tab.run(everywhere);
    expect(`${size}: a drag turns it`, Object.keys(before).some((part) => after[part] && Math.hypot(after[part][0] - before[part][0], after[part][1] - before[part][1]) > 20), true);
  })));
}
