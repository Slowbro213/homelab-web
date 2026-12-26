// Breaks the three in every way there is, each time in a homelab of its own.
import { chapter, settle } from "./homelab.mjs";
import { sleep } from "./firefox.mjs";

const endings = {
  one: /^There were three again after [\d.]+ seconds\. /, all: /^There were three again after [\d.]+ seconds\. /, new: /^All three were swapped after [\d.]+ seconds\. /,
  bad: /^The bad one was gone again after [\d.]+ seconds\. /, drift: /^Argo CD had sent the two away after [\d.]+ seconds\. /,
};
// Who has to turn up in the story, in this order.
const cast = {
  one: ["You", "Glove", "ReplicaSet", "Scheduler", "Kubelet"],
  all: ["You", "Glove", "ReplicaSet", "Scheduler", "Kubelet"],
  new: ["You", "Glove", "Deployment", "Scheduler", "Kubelet", "Deployment"],
  bad: ["You", "Glove", "Deployment", "Scheduler", "Kubelet", "Glove", "Deployment"],
  drift: ["You", "Glove", "ReplicaSet", "Scheduler", "Kubelet", "Argo CD", "ReplicaSet"],
};

const plan = () => document.querySelector("#plan").textContent;
const ready = () => !document.querySelector('#pulls [aria-disabled="true"]');

/** Waits for longer than usual, because some experiments take their time. */
async function patiently(tab, code, ...values) {
  for (let tries = 0; ; tries++) {
    try {
      return await tab.until(code, ...values);
    } catch (error) {
      if (tries >= 7) throw error;
    }
  }
}

export default async function ({ visitor, start, expect, picture }) {
  await Promise.all(Object.keys(endings).map((what, i) => visitor(...(i % 2 ? [390, 844] : [1440, 900]), async (tab, browser) => {
    const { address } = await start(), button = `#pulls [data-do="${what}"]`;
    await settle(tab, address);
    await chapter(tab, "pull");
    expect(`${what}: who answers`, await tab.until(() => /answered/.test(document.querySelector("#answer b").textContent) && document.querySelector("#answer").textContent), /^[a-z0-9]{5} on (cachyos|tux) answeredafter \d+ ms$/);
    await tab.until(ready);
    await tab.run(() => {
      window.answers = new Set();
      new MutationObserver(() => window.answers.add(document.querySelector("#answer").dataset.state)).observe(document.querySelector("#answer"), { attributes: true, childList: true, subtree: true });
    });
    await tab.clickOn(button);
    expect(`${what}: the story begins`, await tab.until(() => document.querySelector("#story li p")?.textContent), "You pressed the button.");
    expect(`${what}: nobody can press now`, await tab.run(() => document.querySelectorAll('#pulls [aria-disabled="true"]').length), 5);
    expect(`${what}: who answers can be seen`, await tab.run(() => {
      const { top, bottom } = document.querySelector("#answer").getBoundingClientRect(), stage = document.querySelector("#stage").getBoundingClientRect(), wide = stage.left > 0;
      return bottom <= innerHeight && top >= (wide ? 0 : stage.bottom) || `from ${Math.round(top)} to ${Math.round(bottom)}, on a screen of ${innerHeight}`;
    }), true);

    if (what === "all") {
      // Somebody else watches the same homelab, and can't press now.
      const other = await browser.open(1440, 900);
      await other.go(`${address}/#pull`);
      expect("what another visitor hears", await other.until((plan) => /faster:/.test(document.querySelector("#plan").textContent) && document.querySelector("#plan").textContent), "Somebody else was faster: pull out all three. You can watch.");
      expect("who that was, for another visitor", await other.until(() => document.querySelector("#story li p")?.textContent), "Somebody pressed the button.");
    }

    const report = await patiently(tab, () => document.querySelector("#plan b") && document.querySelector("#plan").textContent);
    expect(`${what}: how it went`, report, endings[what]);
    expect(`${what}: how many questions`, report, what === "all" ? /Your browser asked \d+ times and got no answer/ : /Your browser asked \d+ times (in the meantime, and somebody answered every time|and got no answer)/);
    expect(`${what}: whether there was no answer`, await tab.run(() => window.answers.has("no")), /got no answer/.test(report));
    const who = await tab.run(() => [...document.querySelectorAll("#story li b")].map((b) => b.textContent.replace(/s? on .*$/, "")));
    let at = -1;
    const missing = cast[what].filter((name) => { const next = who.indexOf(name, at + 1); if (next < 0) return true; at = next; return false; });
    expect(`${what}: who is missing in the story, ${who.join(", ")}`, missing, []);
    await picture(tab, what);
    if (what !== "one") return;

    // Two at once is all that one visitor gets.
    await tab.clickOn(button);
    expect("while they rest", await tab.until(plan), /^Not yet\. They get \d seconds? of rest\.$/);
    await tab.until(ready);
    await tab.clickOn(button);
    await patiently(tab, () => /pressed the button/.test(document.querySelector("#story").textContent) && !document.querySelector("#plan b"));
    await patiently(tab, () => document.querySelector("#plan b") && !document.querySelector('#pulls [aria-disabled="true"]'));
    await tab.clickOn(button);
    await sleep(500);
    expect("a third time", await tab.run(plan), /^Not now\. ./);
  })));
}
