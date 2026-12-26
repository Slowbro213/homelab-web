// A recorded run, for those who come while the homelab is off.
import type { Box, Lamp, Run, Step } from "./protocol.ts";

export type Answer = [ms: number, lamp: string | null, took: number];

/** What dev/record.mjs has written down: the lamps before it, the run, and who answered how
    long after the button was pressed. */
export type Recording = { copy?: true; lamps: Lamp[]; run: Run; answers: Answer[] };

/** The lamps after some steps. A run says everything that happens to them, so nothing else has to be recorded. */
export function after(before: Lamp[], steps: Step[]): Lamp[] {
  const lamps = new Map(before.map((lamp) => [lamp.id, { ...lamp }]));
  for (const { what, lamp: id, on } of steps) {
    if (!id) continue;
    if (what === "made") lamps.set(id, { id, on: "", state: "waiting", version: "" });
    if (what === "gone") lamps.delete(id);
    const lamp = lamps.get(id);
    if (!lamp) continue;
    if (on) lamp.on = on;
    if (what === "placed") lamp.state = "starting";
    if (what === "ready") lamp.state = "on";
    if (what === "deleted") lamp.state = "stopping";
  }
  return [...lamps.values()];
}

/** What was in the box so many milliseconds after the button was pressed. Before that, there's no run yet. */
export function boxAt({ lamps, run }: Recording, ms: number, id: number): Box {
  const steps = run.steps.filter((s) => s.ms <= ms), done = ms >= run.ms;
  const changed = run.what === "drift" && steps.some((s) => s.what === "changed") && !steps.some((s) => s.what === "reverted" || s.what === "helped");
  return {
    v: 2, glove: true, wanted: changed ? 5 : 3, version: "", lamps: after(lamps, steps), wait: 0, waits: {},
    run: ms < 0 ? null : { ...run, id, ms: Math.min(ms, run.ms), done, steps },
  };
}
