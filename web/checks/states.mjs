// What the page says when all isn't well.
import { chapter } from "./homelab.mjs";
import { sleep } from "./firefox.mjs";

const now = (name) => `[data-machine="${name}"] .now`, value = (name, what) => `[data-machine="${name}"] [data-measure="${what}"] b`;
const percent = /^\d+%$/, unknown = "?", silent = "", empty = /^I can't tell what runs where right now/;
const lost = { [now("cachyos")]: /^I can't tell/, [now("tux")]: /^I can't tell/, [value("cachyos", "cpu")]: unknown, [value("tux", "disk")]: unknown, "#sum": empty, "#facts": silent, "#changes": /^I can't tell/, ".nap .state": silent, '.chips [data-part="postgres"] span': silent };
const wanted = {
  healthy: {
    "#status": /^Made up, (just now|\d+ s ago)/, "#answer b": /^[a-z0-9]{5} on (cachyos|tux) answered$/, "#plan": /^These three pods are shared by everybody/, "#sum": /^\d+ blocks right now\. \d+ of them are round/, "#facts": /^That's \d+ pods right now/, "#changes": /ago|just now/,
    [now("cachyos")]: /It's been on for/, [now("tux")]: /It's been on for/, [value("cachyos", "cpu")]: percent, [value("tux", "disk")]: percent, ".nap .state": /^(Asleep|Awake)/, '.chips [data-part="postgres"] span': /^\d$/,
  },
  degraded: { "#status": /, but tux is down$/, "#sum": /everything runs on cachyos right now/, [now("cachyos")]: /It's been on for/, [now("tux")]: /^It's off, or it can't be reached\./, [value("cachyos", "cpu")]: percent, [value("tux", "cpu")]: unknown, [value("tux", "disk")]: unknown },
  stale: { "#status": /^Made up, 1[89]\d s ago/, "#sum": /^\d+ blocks right now/ },
  unknown: { "#status": /^The last reading is \d+ minutes old$/, "#plan": /^Glove isn't running right now/, ...lost },
  away: { "#status": /^My homelab doesn't answer$/, "#answer": /^My homelab doesn't answer/, "#plan": /These buttons play a recording of what happened another time\.$/, ...lost },
};
const text = (selector) => document.querySelector(selector).textContent.trim();

const says = (selector, want) => new RegExp(want).test(document.querySelector(selector).textContent.trim());

/** Waits until the page has an opinion, and compares all of its texts. Those that say something may take a bit longer. */
async function compare(tab, state, expect) {
  await tab.until(says, "#status", wanted[state]["#status"].source).catch(() => {});
  // That's where the page asks every second who's there.
  await chapter(tab, "pull");
  await sleep(1500);
  for (const [selector, want] of Object.entries(wanted[state])) {
    if (want instanceof RegExp) await tab.until(says, selector, want.source).catch(() => {});
    expect(`${state}: ${selector}`, await tab.run(text, selector), want);
  }
}

export default async function ({ open, visitor, start, expect, picture }) {
  const browser = await open();
  await Promise.all(Object.keys(wanted).filter((state) => state !== "away").map(async (state) => {
    const { address } = await start(state), tab = await browser.open(1440, 900);
    await tab.go(address);
    await compare(tab, state, expect);
    await picture(tab, state);
  }).concat([
    // Nobody answers, so the buttons play what happened another time.
    visitor(1440, 900, async (tab) => {
      const { address } = await start("away");
      await tab.go(address);
      await compare(tab, "away", expect);
      await chapter(tab, "request");
      await tab.clickOn("#requests button", "Ask");
      expect("away: a request", await tab.until(() => document.querySelector("#forks .took").textContent.trim()), /^Cloudflare answered from [A-Z]{3}, but my home didn't\.$/);
      await sleep(6500);
      expect("away: how far it gets", await tab.run(() => [...document.querySelectorAll(".request [data-now]")].map((li) => li.dataset.name).join()), "Cloudflare");
      await chapter(tab, "guards");
      await tab.clickOn("#wishes button");
      expect("away: the guards", await tab.until(() => document.querySelector("#verdict").textContent), "I can't reach the guards right now.");
      await chapter(tab, "pull");
      await tab.clickOn("#pulls button", "Pull one out");
      expect("away: who answers", await tab.until(() => document.querySelector("#answer").dataset.state === "yes" && document.querySelector("#answer").textContent), /^[a-z0-9]{5} on (cachyos|tux) answeredrecorded .*on \w+ \d+, \d+$/);
      expect("away: who pressed", await tab.until(() => document.querySelector("#story li p")?.textContent), "I pressed the button.");
      expect("away: the line", await tab.run(text, "#status"), "My homelab doesn't answer");
      await picture(tab, "recording");
      expect("away: how it went", await tab.until(() => document.querySelector("#plan b") && document.querySelector("#plan").textContent), /^There were three again after [\d.]+ seconds\. I asked \d+ times in the meantime, and got an answer every time\.$/);
      expect("away: afterwards", await tab.until(() => document.querySelector("#answer").dataset.state === "none" && document.querySelector("#answer b").textContent), "My homelab doesn't answer");
      expect("away: how it went stays", await tab.run(text, "#plan"), /^There were three again/);
    }),
    // So many people are behind one address that there's no line left for this visitor.
    (async () => {
      const { address, keyhole } = await start();
      const lines = await Promise.all(Array.from({ length: 20 }, () => fetch(`${keyhole}/live`, { headers: { Origin: address } })));
      expect("crowded: lines for the others", lines.filter((l) => l.ok).length, 20);
      const tab = await browser.open(1440, 900);
      await tab.go(`${address}/#pull`);
      expect("crowded: the buttons", await tab.until(() => /^So many people/.test(document.querySelector("#plan").textContent) && document.querySelectorAll('#pulls [aria-disabled="true"]').length), 5);
      expect("crowded: who answers", await tab.until(() => /answered$/.test(document.querySelector("#answer b").textContent)), true);
      expect("crowded: the reading", await tab.run(text, "#status"), /^Made up, /);
      await picture(tab, "crowded");
      for (const line of lines) await line.body?.cancel();
    })(),
  ]));
}
