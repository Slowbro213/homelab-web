// Reads the logs: in their own chapter, behind an experiment, and next to the guards.
import { chapter, settle } from "./homelab.mjs";
import { sleep } from "./firefox.mjs";

const text = (selector) => document.querySelector(selector).textContent.trim();
const rows = () => [...document.querySelectorAll("#slips li:not(.blank) button")].map((b) => b.querySelector("b").parentElement.textContent);
/** Runs in the page: what the open card says. */
const page = () => {
  const card = document.querySelector("#line"), at = (id) => document.getElementById(id);
  return card.matches(":popover-open") && {
    place: at("line-place").textContent, title: at("line-title").textContent, when: at("line-when").textContent, text: at("line-text").textContent, why: at("line-why").textContent,
    gaps: at("line-text").querySelectorAll("[role=img]").length, explained: at("line-gaps").checkVisibility(),
    marks: [...new Set([...at("line-text").querySelectorAll("mark")].map((m) => m.textContent))], values: [...at("line-values").querySelectorAll("mark")].map((m) => m.textContent),
    meanings: [...at("line-values").querySelectorAll("dd")].every((d) => d.textContent), focus: card.contains(document.activeElement),
  };
};
/** Glove and lookout sometimes take a few seconds to notice something. */
const patiently = (tab, what) => tab.until(what).catch(() => tab.until(what));
/** The focus, if it's in a list of lines or in a story. */
const back = () => document.activeElement.closest("li")?.textContent ?? document.activeElement.tagName;

export default async function ({ visitor, start, expect, picture }) {
  // Keyhole only gives all lines to an address every two seconds, so everybody gets a homelab of their own.
  const visit = (id, what, [width, height] = [1440, 900], state = "healthy") => visitor(width, height, async (tab) => {
    const { address } = await start(state);
    if (state === "healthy") await settle(tab, address); else await tab.go(address);
    await chapter(tab, id);
    await what(tab, width);
  });
  /** Goes from page to page like in a book, and looks at each of them. */
  const leaf = async (tab, name, times) => {
    const seen = [];
    for (let i = 0; i < times; i++) {
      const now = await tab.until(page);
      seen.push(now.place);
      expect(`${name}, ${now.place}: nothing is missing`, [now.title.length > 9, now.when.length > 9, now.text.length > 9, now.why.length > 9, now.meanings, /undefined|something is|\{\w+\}/.test(now.title)], [true, true, true, true, true, false]);
      expect(`${name}, ${now.place}: gaps are explained`, now.explained, now.gaps > 0);
      expect(`${name}, ${now.place}: what's marked has a meaning`, now.marks.filter((m) => !now.values.includes(m)), []);
      expect(`${name}, ${now.place}: the focus stays`, now.focus, true);
      await tab.press("ArrowLeft");
      if (i + 1 < times) await tab.until((place) => document.querySelector("#line-place").textContent !== place, now.place);
    }
    return seen;
  };

  await Promise.all([
    ...[[1440, 900], [390, 844]].map((size) => visit("lines", async (tab, width) => {
      // The newest twelve come by themselves, and the page asks for the rest.
      await tab.until(() => Number(/newest of (\d+)/.exec(document.querySelector("#lately").textContent)?.[1]) > 20);
      const all = await tab.until((rows) => { const now = [...document.querySelectorAll("#slips li:not(.blank) button")]; return now.length === rows && now.map((b) => b.querySelector("b").parentElement.textContent); }, 8);
      expect(`${width}: lines in the beginning`, all.length, 8);
      expect(`${width}: how good they are`, await tab.until(() => /^The newest of \d+ made-up lines, read (just now|\d+ s ago)\.$/.test(document.querySelector("#lately").textContent) || !document.querySelector("#fresh").hidden), true);
      expect(`${width}: every line has the same room`, await tab.run(() => new Set([...document.querySelectorAll("#slips li")].map((li) => li.getBoundingClientRect().height)).size), 1);
      await tab.clickOn("#older");
      expect(`${width}: more of them`, (await tab.run(rows)).length, 18);

      await tab.run(() => document.querySelector("#slips").scrollIntoView({ behavior: "instant" }));
      await tab.clickOn("#slips li:nth-child(3) button");
      const [first] = await leaf(tab, `${width}: a book`, 4);
      expect(`${width}: where it opens`, first, /^3 of \d+$/);
      await picture(tab, `reader-${width}`);
      const last = await tab.run(page), chosen = await tab.run(() => [...document.querySelectorAll("#slips [aria-current]")].length);
      expect(`${width}: the list shows which one it is`, chosen, 1);
      await tab.clickOn("#later");
      expect(`${width}: back to a newer one`, await tab.until((place) => { const now = document.querySelector("#line-place").textContent; return now !== place && now; }, last.place), /^6 of/);
      await tab.press("Escape");
      expect(`${width}: closed`, await tab.run(page), false);
      expect(`${width}: the focus is on that line`, await tab.run(back), (await tab.run(rows))[5] && new RegExp(`^${(await tab.run(rows))[5].replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));

      // Only one layer.
      await tab.run(() => document.querySelector("#sorts").scrollIntoView({ behavior: "instant" }));
      await tab.clickOn('#sorts [data-layer="keep"]');
      expect(`${width}: only one layer`, [await tab.until(() => new Set([...document.querySelectorAll("#slips .tile")].map((t) => t.dataset.color)).size), await tab.run(() => document.querySelector("#slips .tile").dataset.color)], [1, "keep"]);
      expect(`${width}: which one`, await tab.until(() => document.querySelector("#fresh").hidden && document.querySelector("#lately").textContent), /^Where things are kept\. The newest of \d+ made-up lines/);
      await picture(tab, `layer-${width}`);
      await tab.clickOn("#sorts button", "All");
      expect(`${width}: all of them again`, await tab.run(() => new Set([...document.querySelectorAll("#slips .tile")].map((t) => t.dataset.color)).size > 1), true);

      // The list waits until somebody wants to see what's new.
      const before = await tab.run(rows), fresh = () => !document.querySelector("#fresh").hidden && document.querySelector("#fresh").textContent;
      // Kyverno writes something down when it stops somebody, and lookout finds that a few seconds later.
      await tab.run(() => fetch(`${document.documentElement.dataset.keyhole}/gate/latest`, { method: "POST" }).then((r) => r.status));
      const new_ = await patiently(tab, fresh);
      expect(`${width}: there's something new`, new_, /^Show \d+ new lines?$/);
      expect(`${width}: the list hasn't changed`, await tab.run(rows), before);
      await tab.clickOn("#fresh");
      expect(`${width}: and now it has`, [await tab.run(rows).then((now) => now.length === before.length), await tab.run(() => document.activeElement === document.querySelector("#slips button"))], [true, true]);
    }, size)),

    // Behind an experiment.
    ...[[1440, 900], [390, 844]].map((size) => visit("pull", async (tab, width) => {
      await tab.clickOn("#pulls button", "Pull one out");
      await patiently(tab, () => document.querySelector("#plan b") !== null);
      expect(`${width}: steps without lines`, await tab.until(() => { const li = [...document.querySelectorAll("#story li")], bare = li.filter((li) => !li.querySelector("button")); return li.length > 5 && !bare.length && "none"; }), "none");
      await tab.run(() => document.querySelector("#story").scrollIntoView({ behavior: "instant" }));
      await tab.clickOn("#story li:nth-child(1) button");
      expect(`${width}: the first line`, await tab.until(page).then((now) => now.title), "Keyhole handed glove the wish to pull one out.");
      await tab.clickOn("#later");
      expect(`${width}: the next one`, await tab.until(() => /^2 of/.test(document.querySelector("#line-place").textContent) && document.querySelector("#line-title").textContent), /^Glove asked Kubernetes to delete [a-z0-9]{5}\.$/);
      await picture(tab, `story-${width}`);
      await tab.clickOn("#line .close");
      expect(`${width}: back in the story`, await tab.run(back), /^0\.0 sGlove deletes/);
    }, size)),

    // Those who say no.
    ...[[1440, 900], [390, 844]].map((size) => visit("guards", async (tab, width) => {
      await tab.until(() => document.querySelector("#minutes li:not(.blank)"));
      await tab.clickOn('#wishes label:has([value="latest"])');
      await tab.clickOn("#wishes button");
      await tab.until(() => /You've tried/.test(document.querySelector("#verdict").textContent));
      await tab.run(() => document.querySelector("#verdict").scrollIntoView({ behavior: "instant" }));
      await tab.clickOn("#verdict .slips button");
      const answer = await tab.until(page);
      expect(`${width}: the original answer`, [answer.title, answer.text], [/^Kubernetes said no, with the code \d+\.$/.exec(answer.title)?.[0], /disallow-latest-image-tag/.test(answer.text) ? answer.text : "with the rule in it"]);
      await tab.press("Escape");
      expect(`${width}: back at the verdict`, await tab.run(back), /^Kubernetes said no/);
      expect(`${width}: Kyverno's own line`, await tab.until(() => { const li = [...document.querySelectorAll("#minutes li")].find((li) => /^Kyverno/.test(li.textContent)); return li && /(just now|\d+ s ago)$/.test(li.querySelector("small").textContent) && li.querySelector("b").parentElement.textContent; }).catch(() => ""), "Kyverno didn't let visitor in, because of its rule disallow-latest-image-tag.");
      await picture(tab, `guards-${width}`);
    }, size)),

    // Without the homelab, there's what was written down another time.
    visit("lines", async (tab) => {
      expect("away: how good they are", await tab.until(() => /^My homelab doesn't answer\. /.test(document.querySelector("#lately").textContent) && document.querySelector("#lately").textContent), /^My homelab doesn't answer\. Recorded on \w+ \d+, \d{4}\.$/);
      expect("away: lines", (await tab.run(rows)).length, 8);
      expect("away: when they're from", await tab.run(() => [...document.querySelectorAll("#slips small")].every((s) => /\b[A-Z][a-z]{2} \d+, \d+:\d\d [AP]M\b/.test(s.textContent) && !/ago|just now/.test(s.textContent))), true);
      await tab.clickOn("#slips li:nth-child(1) button");
      // These are the real ones, so all of them are worth a look.
      await leaf(tab, "away: a book", 40);
      await picture(tab, "away");
    }, [1440, 900], "away"),
    visit("lines", async (tab) => {
      await sleep(2500);
      expect("unknown: how good they are", await tab.run(text, "#lately"), /^Lookout hasn't got to the logs for \d+ minutes, so there may be newer lines\.$/);
    }, [1440, 900], "unknown"),
  ]);
}
