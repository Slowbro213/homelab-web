// The three programs that visitors may break, and what happens to them.
import type { Answer, Homelab } from "../live/homelab.ts";
import { behind } from "../live/lines.ts";
import type { Experiment, LogLine, Run } from "../live/protocol.ts";
import { plans, recorded, report, seconds, story, type Told } from "../live/words.ts";
import { all, get, make, say } from "./dom.ts";
import { known } from "./kinds.ts";
import { read } from "./reader.ts";
import type { Stage } from "./stage.ts";

const shared = "These three pods are shared by everybody who's here right now, so somebody else may be faster than you.";

export function begin(homelab: Homelab, stage: Stage) {
  const box = get("pulls"), keys = all<HTMLButtonElement>("button", box), answer = get("answer"), [who, how] = [answer.querySelector("b")!, answer.querySelector("span")!], plan = get("plan"), list = get("story"), hint = get("behind");
  let sending = false, over: Experiment | null = null, said: { title: string; text: string; until: number } | null = null, shown = "", last: Answer | null = null, since = 0;

  /** One place says everything: what would happen, what's happening, and how it went. */
  const tell = () => {
    const now = Date.now(), run = homelab.open ? homelab.news.box?.run ?? null : null;
    if (said && now > said.until) said = null;
    let title = "", text = shared;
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

  const presser = (id: number) => id < 0 ? "I" : id === homelab.mine ? "You" : "Somebody";
  let run: Run | null = null, played = false;

  /** A step of the story. It stays the same element while more is known about it, or a tap on it would get lost. */
  const step = () => {
    const time = make("time"), who = make("b"), text = make("span"), key = make("button"), item = make("li", "", time, make("p", "", who, " ", text));
    let first: LogLine | null = null, all: LogLine[] = [];
    key.type = "button";
    key.addEventListener("click", () => {
      if (first) read({ lines: all, backwards: false, turned: (line) => {
        const at = line ? parts.findIndex((lines) => lines.includes(line)) : -1;
        for (const [i, s] of steps.entries()) if (i === at) s.key.setAttribute("aria-current", "true"); else s.key.removeAttribute("aria-current");
        return steps[at]?.key;
      } }, first);
    });
    return { item, key, show: (told: Told, own: LogLine[], lines: LogLine[]) => {
      say(time, `${(told.ms / 1000).toFixed(1)} s`);
      say(who, told.who);
      say(text, told.text);
      [first, all] = [own[0] ?? null, lines];
      key.ariaLabel = `Read what's behind this: ${told.who} ${told.text}`;
      if (first && !key.isConnected) item.append(key);
      if (!first) key.remove();
    } };
  };
  let steps: ReturnType<typeof step>[] = [], parts: LogLine[][] = [], about = 0, heard = homelab.news.words;
  // Whoever reads something further down doesn't want it to move because somebody else presses a button.
  const write = () => {
    // While a wish is on its way, nobody knows yet whose run this is.
    if (stage.here !== "pull" || !run || sending) return;
    const told = story(run, presser(run.id)), words = homelab.words(run), lines = words.lines.filter(known);
    list.hidden = false;
    // Lines from a real run come in a moment later, but a recording has them right away or not at all.
    hint.hidden = run.id < 0 && !lines.length;
    parts = behind(told, lines, words.start);
    if (about !== run.id) {
      about = run.id;
      steps = [];
      list.replaceChildren();
    }
    // Some steps belong into one that's already there, so all of them are looked at again.
    for (const [i, it] of told.entries()) {
      if (!steps[i]) list.append((steps[i] = step()).item);
      steps[i].show(it, parts[i]!, lines);
    }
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
    // What's behind a step comes in a moment later than the step.
    if (homelab.news.words !== heard || recording) { heard = homelab.news.words; write(); }
  });
  setInterval(tell, 100);
  // Argo CD's own lines come from the logs, and that takes a few seconds more.
  homelab.written(write);
  stage.moved.push((here) => { if (here === "pull") write(); else if (!homelab.open) said = null; });
}
