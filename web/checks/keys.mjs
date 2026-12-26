// Goes through the page with nothing but a keyboard.
import { chapter, settle, still } from "./homelab.mjs";

/** Runs in the page: what has the focus, and whether one can see that. */
function focused() {
  const e = document.activeElement;
  if (!e || e === document.body) return null;
  // The switches are hidden, and what's next to them shows the focus instead.
  const shows = [e, e.nextElementSibling].filter(Boolean).some((x) => {
    const { outlineStyle, outlineWidth } = getComputedStyle(x);
    return outlineStyle !== "none" && parseFloat(outlineWidth) >= 2;
  });
  const box = e.getClientRects()[0] ?? e.getBoundingClientRect(), top = document.elementFromPoint(box.x + Math.min(box.width / 2, 40), box.y + Math.min(box.height / 2, 12));
  return { name: `${e.tagName.toLowerCase()} ${(e.ariaLabel || e.labels?.[0]?.textContent || e.textContent || "").trim().replaceAll(/\s+/g, " ").slice(0, 40)}`, shows, seen: !!top && (e.contains(top) || !!e.labels?.[0]?.contains(top)) };
}

/** Runs in the page: how many percent of the drawing aren't what they were the first time. */
function changed() {
  const canvas = document.querySelector("#model"), { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height), first = window.first ??= data;
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i] - first[i]) + Math.abs(data[i + 1] - first[i + 1]) + Math.abs(data[i + 2] - first[i + 2]) > 90) n++;
  return n * 400 / data.length;
}

export default async function ({ visitor, start, expect, picture }) {
  const { address } = await start();
  await Promise.all([[1440, 900], [390, 844]].flatMap(([width, height]) => [
    visitor(width, height, async (tab) => {
      await settle(tab, address);
      const at = () => tab.run(() => { const { activeElement: e } = document; return e.dataset.part ?? (e.id || e.className); }), open = () => tab.run(() => document.querySelector(".card:popover-open")?.dataset.part ?? "");

      // From a name to its card, to another card, and back.
      await chapter(tab, "keep");
      await still(tab);
      await tab.run(() => document.querySelector('.chips [data-part="vault"]').focus());
      await tab.press("Enter");
      expect(`${width}: Enter opens a card`, await open(), "vault");
      // In Firefox, the card is a stop as well, because it can be scrolled.
      for (let i = 0; i < 2 && await at() !== "close"; i++) await tab.press("Tab");
      expect(`${width}: the next stop is in the card`, await at(), "close");
      await picture(tab, `card-${width}`);
      while (await tab.run(() => document.activeElement.textContent) !== "PostgreSQL") await tab.press("Tab");
      await tab.press("Enter");
      expect(`${width}: from one card to another`, [await open(), await tab.until(() => document.activeElement.closest("#part-postgres")?.dataset.part)], ["postgres", "postgres"]);
      await tab.press("Escape");
      expect(`${width}: Escape closes it`, [await open(), await at()], ["", "vault"]);

      // From a card into its chapter. That's where the next stop is, too.
      const link = async (part, press) => {
        await tab.run((part) => document.getElementById(`part-${part}`).showPopover(), part);
        await tab.run((part) => document.querySelector(`#part-${part} a[href^="#"]`).focus(), part);
        await press(`#part-${part} a[href^="#"]`);
        // The next card would close again if the page were still on its way.
        return tab.until(() => !document.querySelector(".card:popover-open") && document.querySelector('.contents [aria-current]')?.hash === location.hash && location.hash);
      };
      expect(`${width}: from a card into its chapter`, await link("kyverno", () => tab.press("Enter")), "#guards");
      await tab.press("Tab");
      expect(`${width}: the next stop is there`, await tab.run(() => document.activeElement.closest("section")?.id), "guards");
      expect(`${width}: from a card into the chapter that's there already`, [await link("glovebox", (a) => tab.clickOn(a)), await link("glovebox", (a) => tab.clickOn(a))], ["#pull", "#pull"]);

      // The drawing turns with the arrows. There are no pods in this one, so nothing else changes.
      await chapter(tab, "nixos");
      await tab.run(() => document.querySelector("#model").focus({ preventScroll: true }));
      await still(tab);
      await tab.run(changed);
      await tab.press("ArrowRight");
      await still(tab);
      const there = await tab.run(changed);
      await tab.press("ArrowLeft");
      await still(tab);
      expect(`${width}: the arrows turn it, and back`, [there > 5, await tab.run(changed) < 0.5], [true, true]);

      // Only one of them can do that at a time.
      if (width < 1000) return;
      await chapter(tab, "pull");
      await tab.until(() => !document.querySelector('#pulls [aria-disabled="true"]'));
      await tab.run(() => document.querySelector('#pulls [data-do="one"]').focus());
      await tab.press("Enter");
      expect(`${width}: Enter breaks something`, await tab.until(() => document.querySelector("#story li p")?.textContent), "You pressed the button.");
    }),
    visitor(width, height, async (tab) => {
      // Every stop on the way through. This one comes to its end outside of the page.
      await settle(tab, address);
      // Buttons may still come in on the way, such as the one for new lines, and whoever is past them doesn't have to go back.
      await tab.until(() => document.querySelector("#slips button"));
      await tab.run(() => {
        window.there = new Set([...document.querySelectorAll("a[href], button, input, summary, [tabindex='0']")].filter((e) => e.checkVisibility({ visibilityProperty: true })));
        window.been = new Set();
        document.addEventListener("focusin", (e) => window.been.add(e.target));
      });
      const stops = [];
      await tab.press("Tab");
      expect(`${width}: the first stop`, (await tab.run(focused)).name, "a Skip the drawing");
      for (let i = 0; i < 200; i++) {
        const stop = await tab.run(focused);
        if (!stop) break;
        stops.push(stop);
        await tab.press("Tab");
      }
      expect(`${width}: left out`, await tab.run(() => [...window.there].filter((e) => !window.been.has(e) && e.checkVisibility({ visibilityProperty: true })).map((e) => e.id || e.textContent.trim().slice(0, 40))), []);
      expect(`${width}: stops that don't show the focus`, stops.filter((s) => !s.shows).map((s) => s.name), []);
      expect(`${width}: stops behind something, or off the screen`, stops.filter((s) => !s.seen).map((s) => s.name), []);
    }, { calm: true }),
  ]));
}
