// The three programs that visitors may break, and what happens to them.
import type { Answer, Homelab } from "../live/homelab.ts";
import type { Experiment, Run } from "../live/protocol.ts";
import { plans, recorded, report, seconds, story } from "../live/words.ts";
import { all, get, make, say } from "./dom.ts";
import type { Stage } from "./stage.ts";

const hint = "These three pods are shared by everybody who's here right now, so somebody else may be faster than you.";

export function begin(homelab: Homelab, stage: Stage) {
  const box = get("pulls"), keys = all<HTMLButtonElement>("button", box), answer = get("answer"), [who, how] = [answer.querySelector("b")!, answer.querySelector("span")!], plan = get("plan"), list = get("story");
  let sending = false, over: Experiment | null = null, said: { title: string; text: string; until: number } | null = null, shown = "", last: Answer | null = null, since = 0;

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
      write();
    });
  }

  const presser = (id: number) => homelab.news.recording ? "I" : id === homelab.mine ? "You" : "Somebody";
  let run: Run | null = null, played = false;
  // Whoever reads something further down doesn't want it to move because somebody else presses a button.
  const write = () => {
    // While a wish is on its way, nobody knows yet whose run this is.
    if (stage.here !== "pull" || !run || sending) return;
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

  const show = () => {
    const { there, recording } = homelab.news, off = there === false && !recording && !last?.lamp;
    if (!off && !last) return;
    answer.dataset.state = off ? "none" : last!.lamp ? "yes" : "no";
    say(who, off ? "My homelab doesn't answer" : last!.lamp ? `${last!.lamp} on ${last!.on} answered` : "No answer");
    say(how, off ? "It may be off, or my internet is down." : recording ? recorded(recording) : last!.lamp ? `after ${last!.ms} ms` : last!.at - since > 900 ? `for ${seconds(last!.at - since)}` : "");
  };
  homelab.answered((now) => {
    if (now.lamp || !last || last.lamp) since = now.at;
    last = now;
    show();
  });
  homelab.hear(({ recording }) => {
    // What a recording has said doesn't count any more when it's over.
    if (played && !recording) last = null;
    played = !!recording;
    show();
    tell();
  });
  setInterval(tell, 100);
  stage.moved.push((here) => { if (here === "pull") write(); else if (!homelab.open) said = null; });
}
