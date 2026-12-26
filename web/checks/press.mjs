// Presses the red button in every way there is, each in a homelab of its own.
import { sleep } from "./firefox.mjs";
import { settle } from "./homelab.mjs";

const titles = { one: "One lamp", all: "All lamps", new: "New version", bad: "Broken version", drift: "Behind Git's back" };
// Who has to turn up in the printout, in this order.
const cast = {
  one: ["You", "Glove", "ReplicaSet", "Scheduler", "Kubelet"],
  all: ["You", "Glove", "ReplicaSet", "Scheduler", "Kubelet"],
  new: ["You", "Glove", "Deployment", "Scheduler", "Kubelet", "Deployment"],
  bad: ["You", "Glove", "Deployment", "Scheduler", "Kubelet", "Glove", "Deployment"],
  drift: ["You", "Glove", "ReplicaSet", "Scheduler", "Kubelet", "Argo CD", "ReplicaSet"],
};

const text = (selector) => document.querySelector(selector).textContent.trim().replaceAll(/\s+/g, " ");

/** Waits for longer than usual, because some experiments take their time. */
async function patiently(tab, code, ...values) {
  for (let tries = 0; ; tries++) {
    try {
      return await tab.until(code, ...values);
    } catch (error) {
      if (tries >= 9) throw error;
    }
  }
}

export default async function ({ visitor, start, expect, picture }) {
  await Promise.all(Object.entries(titles).map(([what, title], i) => visitor(...(i % 2 ? [390, 844] : [1440, 900]), async (tab, browser) => {
    const { address } = await start();
    await settle(tab, address);
    await tab.clickOn(".selector label", title);
    await tab.clickOn("#press");
    expect(`${what}: the cover after one click`, await tab.run(() => document.querySelector("#guard").classList.contains("open")), true);
    expect(`${what}: what the button is called`, await tab.run(text, "#press-text"), `Press the red button: ${title.toLowerCase()}`);
    await tab.clickOn("#press");
    await tab.until(() => document.querySelector("#ready").textContent === "Working");
    await sleep(900); // for the way up to the lamps, where a phone has to scroll
    expect(`${what}: the lamps are in view`, await tab.run(() => {
      const { top, bottom } = document.querySelector("#sockets").getBoundingClientRect();
      return top >= 0 && bottom <= innerHeight || `from ${Math.round(top)} to ${Math.round(bottom)}, on a screen of ${innerHeight}`;
    }), true);

    if (what === "all") {
      // Somebody else watches the same homelab, and can't press now.
      const other = await browser.open(1440, 900);
      await other.go(address);
      expect("what another visitor hears", await other.until(() => {
        const [title, what] = ["#ready", "#what"].map((s) => document.querySelector(s).textContent);
        return title !== "One moment" && title !== "Locked" && `${title}. ${what}`;
      }), "Not your turn. Somebody else has just pressed it: all lamps. You can watch.");
      expect("who that was, for another visitor", await other.until(() => document.querySelector("#story li:not(.none) b")?.textContent), "A visitor");
    }

    const report = await patiently(tab, (title) => {
      const said = document.querySelector("#report").textContent;
      return /until all was well|really went wrong/.test(said) && said.startsWith(title) && said;
    }, title);
    expect(`${what}: the report`, report, new RegExp(`^${title}: [\\d.]+ seconds from the button until all was well\\. Your browser asked \\d+ times?`));
    expect(`${what}: who answered`, report, what === "all" ? /got no answer/ : /somebody answered every time|got no answer/);
    const who = await tab.run(() => [...document.querySelectorAll("#story li b")].map((b) => b.textContent.replace(/s? on .*$/, "")));
    let at = -1;
    const missing = cast[what].filter((name) => { const next = who.indexOf(name, at + 1); if (next < 0) return true; at = next; return false; });
    expect(`${what}: who is missing in the printout, ${who.join(", ")}`, missing, []);
    expect(`${what}: the printout's title`, await tab.run(text, "#story-title"), `${title}, just now`);
    expect(`${what}: three are wanted, and lit`, await tab.run(() => [document.querySelector("#wanted").textContent, document.querySelector("#lit").textContent, document.querySelector("#differs").hidden]), ["3", "3", true]);
    await picture(tab, what);
    if (what !== "one") return;

    // Two at once is all that one visitor gets.
    for (let i = 0; i < 2; i++) {
      await patiently(tab, () => document.querySelector("#ready").textContent === "Ready");
      await sleep(1300); // until the cover is down again
      await tab.clickOn("#press");
      await tab.clickOn("#press");
      await sleep(400);
    }
    expect("a third time", await tab.run(() => ["#ready", "#what"].map((s) => document.querySelector(s).textContent).join(": ")), /^Not now: ./);
  })));
}
