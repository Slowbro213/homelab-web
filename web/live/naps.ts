// Whether an app is asleep, and what to say about it.
import { span, workload } from "./pods.ts";
import type { Part, Pod } from "./protocol.ts";

export type Nap = { state: "asleep" | "starting" | "on" | "unknown"; pods: Pod[]; since: number | null };

export function nap(parts: Part[] | null, space: string, name: string): Nap {
  const part = parts?.find((p) => p.name === space);
  const pods = part?.pods.filter((p) => p.state !== "stopping" && workload(p.name) === name) ?? [];
  const on = pods.filter((p) => p.state === "on"), since = on.flatMap((p) => p.since ?? []);
  const state = on.length ? "on" : pods.length ? "starting" : part?.asleep.includes(name) ? "asleep" : "unknown";
  return { state, pods, since: since.length ? Math.min(...since) : null };
}

export type Call = { from: number; took: number | null; failed: boolean };

/** What a card says. `call` is how it went when this visitor tried to wake it. */
export function line({ state, since }: Nap, call: Call | null, now: number): string {
  if (call && !call.failed && call.took === null) return `Waking up, ${((now - call.from) / 1000).toFixed(1)} s`;
  if (call?.took != null) return `Awake. It took ${(call.took / 1000).toFixed(1)} s, and you were the one who waited.`;
  if (call?.failed && state !== "on") return "It didn't wake up in time. That happens sometimes, so you'd have to reload the page.";
  if (state === "asleep") return "Asleep";
  if (state === "starting") return "Waking up";
  if (state === "on") return since === null ? "Awake" : `Awake for ${span(now / 1000 - since)}`;
  return "";
}
