// The three programs that visitors may break, and what happens to them.
import type { Homelab } from "../live/homelab.ts";
import type { Experiment, Run } from "../live/protocol.ts";
import { plans, recorded, report, seconds, story } from "../live/words.ts";
import { all, get, make } from "./dom.ts";
import type { Stage } from "./stage.ts";

const hint = "Everybody who's here right now shares these three, so somebody else may be faster than you.";

export function begin(homelab: Homelab, stage: Stage) {
  const box = get("pulls"), keys = all<HTMLButtonElement>("button", box), answer = get("answer"), [who, how] = [answer.querySelector("b")!, answer.querySelector("span")!], plan = get("plan"), list = get("story");
  let sending = false, over: Experiment | null = null, said: { title: string; text: string; until: number } | null = null, shown = "", since: number | null = null;

  /** One place says everything: what would happen, what's happening, and how it went. */
  const tell = () => {
    const now = Date.now(), run = homelab.open ? homelab.news.box?.run ?? null : null;
    if (said && now > said.until) said = null;
    let title = "", text = hint;
    if (said) ({ title, text } = said);
    else if (run) text = homelab.button(run.what).text;
    else if (homelab.news.there === false || !homelab.button("one").can && !resting()) text = homelab.button("one").text;
    else if (over) text = plans[over];
    if (shown !== title + text) {
      shown = title + text;
      plan.replaceChildren(...title ? [make("b", "", title), " "] : [], text);
    }
    const rest = resting();
    box.style.setProperty("--rest", `${rest ? Math.max(0, 100 - rest * 100 / 3) : 0}`);
    for (const key of keys) key.setAttribute("aria-disabled", `${sending || homelab.open || !homelab.button(key.dataset.do as Experiment).can}`);
  };
  /** How many seconds the three still get to rest. */
  const resting = () => {
    const { box, boxAt } = homelab.news;
    return box?.glove && (!box.run || box.run.done) ? Math.max(0, box.wait - (Date.now() - boxAt) / 1000) : 0;
  };

  for (const key of keys) {
    const what = key.dataset.do as Experiment;
    key.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { over = what; tell(); } });
    key.addEventListener("pointerleave", () => { over = null; tell(); });
    key.addEventListener("focus", () => { if (key.matches(":focus-visible")) { over = what; tell(); } });
    key.addEventListener("blur", () => { over = null; tell(); });
    key.addEventListener("click", async () => {
      const state = homelab.button(what);
      if (sending || homelab.open || !state.can) {
        if (!homelab.open && state.text) said = { title: "Not yet.", text: state.text, until: Date.now() + 4000 };
        return tell();
      }
      sending = true;
      said = { title: "", text: plans[what], until: Date.now() + 15_000 };
      tell();
      if (homelab.news.there) stage.send({ path: stage.way(stage.pod("keyhole", "keyhole")), lasts: 800, kind: "wish" });
      const no = await homelab.press(what);
      sending = false;
      said = no ? { title: "Not now.", text: no, until: Date.now() + 6000 } : null;
      tell();
    });
  }

  const presser = (id: number) => homelab.news.recording ? "I" : id === homelab.mine ? "You" : "Somebody";
  let run: Run | null = null;
  // Whoever reads something further down doesn't want it to move because somebody else presses a button.
  const write = () => {
    if (stage.here !== "pull" || !run) return;
    list.hidden = false;
    // Some steps belong into a line that's already there, so all of them are written anew.
    list.replaceChildren(...story(run, presser(run.id)).map(({ ms, who, text }) => make("li", "", make("time", "", `${(ms / 1000).toFixed(1)} s`), make("p", "", make("b", "", who), ` ${text}`))));
  };
  homelab.follow({
    begin: (now) => {
      said = null;
      run = now;
      write();
      stage.send({ path: [stage.pod("keyhole", "keyhole"), stage.pod("keyhole", "glove")], lasts: 300, kind: "wish" });
    },
    step: (step, now) => {
      run = now;
      write();
      // Whatever glove does itself can be seen. The rest is done by Kubernetes.
      const mine = step.what === "deleted" ? now.what === "one" || now.what === "all" : step.what === "changed" || step.what === "helped" || step.what === "reverted" && now.what === "bad";
      if (mine) stage.send({ path: [stage.pod("keyhole", "glove"), "box", ...step.lamp ? [step.lamp] : []], from: performance.now() + 250, lasts: 450, kind: "wish" });
    },
    end: (now, count) => { run = now; write(); said = { ...report(now, count, !!homelab.news.recording), until: Infinity }; tell(); },
  });

  homelab.answered(({ at, lamp, on, ms }) => {
    const { recording } = homelab.news;
    since = lamp ? null : since ?? at;
    answer.dataset.state = lamp ? "yes" : "no";
    who.textContent = lamp ? `${lamp} on ${on} answered` : "No answer";
    how.textContent = recording ? recorded(recording) : lamp ? `after ${ms} ms` : at - since! > 900 ? `for ${seconds(at - since!)}` : "";
  });
  homelab.hear(({ there, recording }) => {
    if (there !== false || recording) return tell();
    answer.dataset.state = "none";
    who.textContent = "My homelab doesn't answer";
    how.textContent = "It may be off, or my internet is.";
    tell();
  });
  setInterval(tell, 100);
  stage.moved.push((here) => { if (here === "pull") write(); else if (!homelab.open) said = null; });
}
