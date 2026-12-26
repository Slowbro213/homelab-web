// The printout: what happened after the button was pressed, step by step.
import type { News } from "./connection.ts";
import { get, make, say } from "./dom.ts";
import { isMine } from "./press.ts";
import { ago, names, recorded, story } from "./words.ts";

const paper = get("story"), title = get("story-title");
let shown: number | null = null, lines = 0;

export function show({ box, ahead, recording }: News) {
  const run = box?.run;
  if (!run) return;
  const all = story(run, recording ? "I" : isMine(run.id) ? "You" : "A visitor");
  if (run.id !== shown) {
    shown = run.id;
    lines = 0;
    paper.replaceChildren();
  }
  say(title, `${names[run.what]}, ${recording ? recorded(recording) : run.done ? ago(Date.now() + ahead, run.at * 1000 + run.ms) : "right now"}`);
  // A line can still change while it's the last one of its kind, so they're all written again.
  paper.replaceChildren(...all.map(({ ms, who, text }, i) =>
    make("li", i >= lines && !run.done ? "new" : "", make("time", "", `+${(ms / 1000).toFixed(2)} s`), make("span", "", make("b", "", who), text))));
  lines = all.length;
}
