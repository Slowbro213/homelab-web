// The smaller instruments: apps that wake up, the log book, the way of a request, the
// day on paper, and the light.
import { sleep } from "./firefox.mjs";
import { settle } from "./homelab.mjs";

export default async function ({ visitor, start, expect, picture }) {
  const visit = (what, width = 1440, height = 900, path = "/") => visitor(width, height, async (tab) => {
    const { address } = await start();
    await settle(tab, address + path);
    await what(tab);
  });
  await Promise.all([
    visit(async (tab) => {
      await tab.clickOn(".nap:has(button:not([hidden])) button", "Wake it up");
      const name = await tab.until(() => [...document.querySelectorAll(".nap")].find((n) => /^Waking up, \d/.test(n.querySelector(".state").textContent))?.dataset.name);
      for (let tries = 0; tries < 4; tries++) {
        const woken = await tab.until((name) => /^Awake\. It took [\d.]+ s/.test(document.querySelector(`.nap[data-name="${name}"] .state`).textContent), name).catch(() => false);
        if (woken) break;
        if (tries === 3) expect(`${name} is awake`, false, true);
      }
      expect("the key is gone", await tab.run((name) => document.querySelector(`.nap[data-name="${name}"] button`).hidden, name), true);
      await picture(tab, "awake");
    }),
    visit(async (tab) => {
      const entries = await tab.run(() => [...document.querySelectorAll("#book details")].map((d) => ({
        title: d.querySelector("b").textContent, rang: [...new Set([...d.querySelectorAll("[data-rang]")].flatMap((s) => s.dataset.rang.trim().split(" ")))].length,
      })));
      expect("entries in the log book", entries.length >= 8, true);
      await tab.clickOn("#lamp-test");
      expect("the lamp test", await tab.run(() => document.querySelectorAll("#alarms .lit").length === document.querySelectorAll("#alarms .window").length), true);
      const loud = entries.find((e) => e.rang > 0);
      await tab.clickOn("#book summary", loud.title);
      expect(`"${loud.title}" lights up`, await tab.until(() => document.querySelectorAll("#alarms .alarm.lit").length > 0), true);
      expect("only one page is open", await tab.run(() => document.querySelectorAll("#book details[open]").length), 1);
      await picture(tab, "log");
    }),
    visit(async (tab) => {
      await tab.run(() => document.querySelector("#route").scrollIntoView({ behavior: "instant" }));
      const took = await tab.until(() => /tries\.$/.test(document.querySelector("#took").textContent) && document.querySelector("#took").textContent);
      expect("how long it took", took, /^It's \d+ ms to a lamp and back\. \d+ ms of it goes to Cloudflare, whose building near you is called MXP, like the airport, and \d+ ms from there to my home\./);
      expect("who answered", await tab.run(() => document.querySelector("#answered").textContent), /^[a-z0-9]{5} on (cachyos|tux)$/);
      await tab.until(() => !document.querySelector("#ask-again").disabled);
      await picture(tab, "way");
    }, 390, 844),
    visit(async (tab) => {
      await tab.run(() => document.querySelector("#day").scrollIntoView({ behavior: "instant" }));
      const read = () => ["#day-time", "#day-cachyos", "#day-tux"].map((s) => document.querySelector(s).textContent);
      const now = await tab.until(() => /\d%/.test(document.querySelector("#day-tux").textContent) && ["#day-time", "#day-cachyos", "#day-tux"].map((s) => document.querySelector(s).textContent));
      await tab.run(() => { const c = document.querySelector("#day-cursor"); c.value = 10; c.dispatchEvent(new Event("input", { bubbles: true })); });
      const then = await tab.run(read);
      expect("another time on the paper", then[0] !== now[0] && /\d%/.test(then[1]), true);
      await tab.clickOn("#day-keys label", "Heat");
      expect("heat has another unit", (await tab.run(read))[1], /°C/);
      expect("curves", await tab.run(() => document.querySelectorAll("#curves path").length >= 2), true);
      await tab.clickOn(".numbers summary");
      expect("rows in the table", await tab.until(() => document.querySelectorAll("#day-table tr").length > 20), true);
      await picture(tab, "day");
    }),
    visit(async (tab) => {
      const wall = () => getComputedStyle(document.body).backgroundColor;
      const before = await tab.run(wall);
      await tab.clickOn("#light");
      expect("the light", await tab.run(wall) !== before, true);
      await tab.run(() => location.reload());
      await tab.until(() => document.readyState === "complete" && document.documentElement.classList.contains("on"));
      expect("the light is remembered", await tab.run(wall) !== before, true);
      await sleep(1200);
      expect("the clock runs", await tab.run(() => document.querySelector("#clock").textContent), /^\d\d:\d\d:\d\d$/);
    }),
    visit(async (tab) => {
      // A link can lead straight to a part of the map.
      expect("a link to a part", await tab.until(() => document.querySelector(".about-part.chosen")?.id), "vault");
      await tab.clickOn(".about-part.chosen a[href^='#']");
      expect("a link on a plate", await tab.run(() => document.querySelector(".about-part.chosen").id !== "vault" && location.hash.length > 1), true);
      await tab.clickOn("#map-keys label", "Only tux");
      expect("only tux", await tab.run(() => [document.querySelectorAll("#wall .lamp.round.on").length, document.querySelectorAll("#wall .lamp.square.on").length > 5]), [0, true]);
      await picture(tab, "map");
    }, 1440, 900, "/#vault"),
    ...[[320, 640], [360, 740], [390, 844], [820, 1100], [1440, 900]].map(([width, height]) => visit(async (tab) => {
      // Whoever reads or taps something doesn't want the page to jump away.
      expect(`what moves at ${width}px without anyone doing anything`, await tab.run(async () => {
        const all = [...document.querySelectorAll("h2[id]")], where = () => all.map((h) => Math.round(h.getBoundingClientRect().top + scrollY));
        const before = where(), moved = {};
        const watch = async (ms, when) => {
          for (const until = performance.now() + ms; performance.now() < until; await new Promise((next) => setTimeout(next, 40))) {
            for (const [i, y] of where().entries()) if (y !== before[i]) { moved[`${all[i].id}, ${when}`] = y - before[i]; before[i] = y; }
          }
        };
        await watch(5000, "at the top");
        for (const h of all) {
          h.scrollIntoView({ behavior: "instant" });
          await watch(h.id === "way" ? 3500 : 700, `at ${h.id}`);
        }
        return moved;
      }), {});
    }, width, height)),
  ]);
}
