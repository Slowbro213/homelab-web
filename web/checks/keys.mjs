// Goes through the page with nothing but a keyboard.
import { sleep } from "./firefox.mjs";
import { settle } from "./homelab.mjs";

/** Runs in the page: what has the focus, and whether one can see that. */
function focused() {
  const e = document.activeElement;
  if (!e || e === document.body) return null;
  // Some inputs are hidden, and something around them shows the focus instead.
  const shows = [e, ...(e.labels ?? []), e.parentElement, e.nextElementSibling].filter(Boolean).some((x) => {
    const { outlineStyle, outlineWidth } = getComputedStyle(x);
    return outlineStyle !== "none" && parseFloat(outlineWidth) >= 2;
  });
  const box = (e.labels?.[0] ?? e).getClientRects()[0] ?? e.getBoundingClientRect();
  const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, box.x + Math.min(box.width / 2, 40))), Math.min(innerHeight - 1, Math.max(0, box.y + Math.min(box.height / 2, 12))));
  return {
    name: `${e.tagName.toLowerCase()} ${(e.ariaLabel || e.labels?.[0]?.textContent || e.textContent || "").trim().replaceAll(/\s+/g, " ").slice(0, 40)}`, group: e.type === "radio" ? e.name : null,
    shows, seen: box.bottom > 0 && box.top < innerHeight && !!top && (e.contains(top) || top.contains(e) || !!e.labels?.[0]?.contains(top)),
  };
}

export default async function ({ visitor, start, expect, picture }) {
  await Promise.all([[1440, 900], [390, 844]].map(([width, height]) => visitor(width, height, async (tab) => {
    const { address } = await start();
    await settle(tab, address);

    // The red button.
    await tab.run(() => { scrollTo(0, 0); document.querySelector("#selector input:checked").focus(); });
    await tab.press("ArrowDown");
    expect(`${width}: what the arrow chooses`, await tab.run(() => document.querySelector("#selector input:checked").value), "all");
    await tab.press("Tab");
    expect(`${width}: after the knob`, await tab.run(() => document.activeElement.id), "press");
    await tab.press("Enter");
    const cover = () => document.querySelector("#guard").classList.contains("open");
    expect(`${width}: Enter lifts the cover`, await tab.run(cover), true);
    await tab.press("Escape");
    expect(`${width}: Escape closes it`, await tab.run(cover), false);
    await tab.press("Enter");
    await sleep(100);
    await tab.press("Enter");
    expect(`${width}: Enter presses the button`, await tab.until(() => document.querySelector("#ready").textContent === "Working"), true);
    await picture(tab, `pressed-${width}`);

    // The map: from a part to its plate, and back.
    await tab.run(() => document.querySelector('#wall a[href="#vault"]').focus());
    await tab.press("Enter");
    expect(`${width}: Enter opens a plate`, await tab.run(() => document.activeElement.id), "vault");
    await tab.press("Escape");
    expect(`${width}: Escape goes back to the map`, await tab.run(() => document.activeElement.getAttribute("href")), "#vault");

    // Every stop on the way through.
    // This comes last, because it ends outside of the page.
    const other = await start();
    await settle(tab, other.address);
    const stops = [];
    await tab.press("Tab");
    expect(`${width}: the first stop`, (await tab.run(focused)).name, /^a (Skip|Go) /);
    for (let i = 0; i < 260; i++) {
      const stop = await tab.run(focused);
      if (!stop) break;
      stops.push(stop);
      await tab.press("Tab");
    }
    const all = await tab.run(() => {
      const seen = new Set();
      return [...document.querySelectorAll("a[href], button, input, summary, [tabindex='0']")].filter((e) => {
        if (e.disabled || e.type === "radio" && (seen.has(e.name) || !seen.add(e.name))) return false;
        return (e.labels?.[0] ?? e).checkVisibility({ visibilityProperty: true });
      }).length;
    });
    expect(`${width}: stops`, stops.length >= all - 2, true);
    expect(`${width}: stops that don't show the focus`, stops.filter((s) => !s.shows).map((s) => s.name), []);
    expect(`${width}: stops behind something, or off the screen`, stops.filter((s) => !s.seen).map((s) => s.name), []);
  }, { calm: true })));
}
