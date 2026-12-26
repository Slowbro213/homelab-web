// Everything else that one can do: wake an app, measure the way, follow a change, look at
// an hour of the day, read the log, and put it all back together. And nothing moves away
// from whoever reads or taps.
import { chapter, settle, still } from "./homelab.mjs";
import { sleep } from "./firefox.mjs";

const text = (selector) => document.querySelector(selector).textContent.trim();

export default async function ({ visitor, start, expect, picture }) {
  // The second one is for presses that everybody else would see.
  const [{ address }, { address: other }] = await Promise.all([start(), start()]);
  const visit = (id, what, width = 1440, height = 900, where = address) => visitor(width, height, async (tab) => {
    await settle(tab, where);
    await chapter(tab, id);
    await what(tab);
  });
  await Promise.all([
    visit("visit", async (tab) => {
      await tab.clickOn(".nap:has(button:not([hidden])) button", "Wake it up");
      const name = await tab.until(() => [...document.querySelectorAll(".nap")].find((n) => /^Waking up, \d/.test(n.querySelector(".state").textContent))?.dataset.name);
      const woken = (name) => /^Awake\. It took [\d.]+ s/.test(document.querySelector(`.nap[data-name="${name}"] .state`).textContent);
      expect(`${name} is awake`, await tab.until(woken, name).catch(() => tab.until(woken, name)).catch(() => false), true);
      expect("the button is gone", await tab.run((name) => document.querySelector(`.nap[data-name="${name}"] button`).hidden, name), true);
      await picture(tab, "awake");
    }),
    visit("cloudflare", async (tab) => {
      await tab.clickOn("#measure");
      const took = await tab.until(() => /tries\.$/.test(document.querySelector("#took").textContent) && document.querySelector("#took").textContent), split = /Cloudflare/.test(took);
      // On a busy computer, the way to a made-up Cloudflare can take as long as all of it.
      expect("how long it took", took, split ? /^It's \d+ ms to my home and back\. \d+ ms of it goes to Cloudflare, whose building near you is called MXP, like the airport, and \d+ ms from there to one of the laptops\./ : /^It's \d+ ms to my home and back\. That's/);
      expect("the ruler", await tab.run(() => [...document.querySelectorAll("#ruler span")].filter((s) => s.checkVisibility()).map((s) => /^\d+ ms$/.test(s.textContent))), split ? [true, true] : []);
      expect("it can be done again", await tab.run(text, "#measure"), "Again");
      await picture(tab, "way");
    }, 390, 844),
    visit("tux", async (tab) => {
      const tile = '[data-machine="tux"] [data-measure="cpu"]';
      const { x, y } = await tab.until((tile) => {
        const svg = document.querySelector(`${tile} svg`), { x, y, width, height } = svg.getBoundingClientRect();
        return svg.querySelector("path").getAttribute("d").length > 200 && { x: x + width * 0.3, y: y + height / 2 };
      }, tile);
      const note = await tab.run(text, `${tile} span`);
      await tab.hover(x, y);
      expect("an hour of the day", await tab.until((tile) => /^at/.test(document.querySelector(`${tile} span`).textContent) && ["b", "span"].map((s) => document.querySelector(`${tile} ${s}`).textContent).join(" "), tile), /^\d+% at \d\d:\d\d$/);
      await picture(tab, "hour");
      await tab.hover(5, 5);
      expect("and now again", await tab.run(text, `${tile} span`), note);
    }),
    visit("brain", async (tab) => {
      const pressed = () => [...document.querySelectorAll('#orders [aria-pressed="true"]')].map((b) => b.textContent);
      await tab.clickOn("#orders button", "Git");
      expect("an order", await tab.run(pressed), ["Git, for Kubernetes"]);
      await tab.clickOn("#orders button", "Terraform");
      expect("another order", await tab.run(pressed), ["Terraform, for what isn't at home"]);
      await tab.clickOn("#orders button", "Terraform");
      expect("no order", await tab.run(pressed), []);

      await chapter(tab, "change");
      await tab.clickOn("#send-change");
      const step = () => [...document.querySelectorAll("#path li")].findIndex((li) => li.hasAttribute("data-now"));
      expect("where a change begins", await tab.until(step).catch(() => 0), 1);
      await picture(tab, "change");
      expect("where it's a moment later", await tab.until(() => document.querySelector("#path li:nth-child(3)[data-now]") !== null), true);
      await chapter(tab, "keyhole");
      expect("whoever goes on doesn't follow it any more", await tab.until(() => !document.querySelector("#path [data-now]")), true);
    }),
    visit("log", async (tab) => {
      expect("entries in the log", await tab.run(() => document.querySelectorAll("#book details").length), 9);
      await still(tab);
      const before = await tab.run(() => document.querySelector("#model").toDataURL().length);
      await tab.clickOn("#book details:nth-of-type(2) summary");
      await tab.until(async (before) => { await new Promise((next) => setTimeout(next, 300)); return document.querySelector("#model").toDataURL().length !== before; }, before);
      await tab.clickOn("#book details:nth-of-type(5) summary");
      expect("open entries", await tab.run(() => [...document.querySelectorAll("#book details")].map((d, i) => d.open && i + 1).filter(Boolean)), [2, 5]);
      await picture(tab, "log");
    }, 390, 844),
    visit("start", async (tab) => {
      await tab.clickOn("#contents-key");
      expect("the contents", await tab.run(() => [document.querySelector("#contents").matches(":popover-open"), document.querySelectorAll("#contents a").length === new Set([...document.querySelectorAll("#contents a")].map((a) => a.hash)).size]), [true, true]);
      await tab.clickOn("#contents a", "Tailscale");
      expect("a line in the contents", await tab.until(() => document.querySelector("#contents a[aria-current]")?.hash === "#tailscale" && location.hash), "#tailscale");
      expect("the contents close", await tab.run(() => document.querySelector("#contents").matches(":popover-open")), false);
      await chapter(tab, "all");
      await tab.clickOn("#together");
      expect("back together", await tab.run(text, "#together"), "Take it apart again");
      await sleep(900);
      await picture(tab, "together");
      await tab.clickOn("#together");
      expect("and apart again", await tab.run(text, "#together"), "Put it back together");
    }, 390, 844),
    ...[[390, 844], [1440, 900], [2560, 1440]].map(([width, height]) => visit("start", async (tab) => {
      const slides = {};
      for (const [button, seconds] of [["#measure", 1.5], ["#orders li:last-child button", 0.5], ["#wishes li:last-child label", 0.5], ["#wishes button", 2.5],
        ["#book details:nth-of-type(2) summary", 0.5], ["#book details:nth-of-type(5) summary", 0.5], ['#pulls [data-do="one"]', 4]]) {
        await tab.run((button) => {
          const pressed = document.querySelector(button), top = () => pressed.getBoundingClientRect().top;
          pressed.scrollIntoView({ block: "center", behavior: "instant" });
          window.slid = 0;
          pressed.addEventListener("click", () => {
            const before = top();
            // While it's held down, a button is two pixels lower.
            const look = () => { window.slid = Math.max(window.slid, Math.abs(top() - before) - 2); window.looking = requestAnimationFrame(look); };
            look();
          }, { once: true, capture: true });
        }, button);
        await tab.clickOn(button);
        await sleep(seconds * 1000);
        const slid = await tab.run(() => { cancelAnimationFrame(window.looking); return Math.round(window.slid); });
        if (slid > 0) slides[button] = slid;
      }
      expect(`what slides away under the finger at ${width}px`, slides, {});
    }, width, height, other)),
    ...[[320, 640], [360, 740], [390, 844], [820, 1100], [1440, 900], [2560, 1440]].map(([width, height]) => visit("start", async (tab) => {
      // Whoever reads or taps something doesn't want the page to jump away.
      expect(`what moves at ${width}px without anyone doing anything`, await tab.run(async () => {
        const all = [...document.querySelectorAll("[data-scene]")], where = () => all.map((e) => e.getBoundingClientRect().top + scrollY);
        const before = where(), moved = {};
        for (const chapter of all) {
          chapter.scrollIntoView();
          for (const until = performance.now() + (chapter.id === "pull" ? 2500 : 450); performance.now() < until; await new Promise((next) => setTimeout(next, 40))) {
            for (const [i, y] of where().entries()) if (Math.abs(y - before[i]) > 0.5) { moved[`${all[i].id}, at ${chapter.id}`] = Math.round((y - before[i]) * 10) / 10; before[i] = y; }
          }
        }
        return moved;
      }), {});
    }, width, height)),
  ]);
}
