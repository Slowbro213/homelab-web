// Plays a recorded run while the homelab doesn't answer. The recordings are part of the
// script, because by then it's too late to fetch them.
import type { Box, Experiment } from "./protocol.ts";
import recordings from "./recordings.json" with { type: "json" };
import { boxAt, type Recording } from "./replay.ts";

export type Played = { box: Box; recording: Recording };

const runs = recordings as unknown as Record<Experiment, Recording>;
// So long the lamps are on before the button is pressed, and after the last answer.
const before = 1200, afterwards = 4000;

let plays = 0;
let timers: ReturnType<typeof setTimeout>[] = [];

/** Shows what was in the box whenever that changed, and nothing at the end, and says who answered. */
export function play(what: Experiment, show: (played: Played | null) => void, hear: (lamp: string | null, took: number) => void) {
  stop();
  const recording = runs[what], { run, answers } = recording;
  const id = --plays; // unlike any real one
  const at = (ms: number, then: () => void) => { timers.push(setTimeout(then, before + ms)); };
  const look = (ms: number) => show({ box: boxAt(recording, ms, id), recording });
  look(-1);
  for (const ms of new Set([...run.steps.map((s) => s.ms), run.ms])) at(ms, () => look(ms));
  for (const [ms, lamp, took] of answers) at(ms, () => hear(lamp, took));
  at(Math.max(run.ms, answers.at(-1)?.[0] ?? 0) + afterwards, () => show(null));
}

export function stop() {
  for (const timer of timers) clearTimeout(timer);
  timers = [];
}
