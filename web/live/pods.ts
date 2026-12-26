// Which pods belong to which part, and what there's to say about them.
import type { Lamp, Panel, Part, Pod } from "./protocol.ts";
import { many } from "./words.ts";

/** Where a part is. With `pods`, it only has those whose names begin like that. */
export type Spot = { id: string; space: string; pods: string[] };
export type Share = { pods: Pod[]; asleep: string[]; sealed: boolean };

/** The part that something in the cluster belongs to. */
export function owner<S extends Spot>(spots: S[], space: string, name: string): S | undefined {
  const here = spots.filter((s) => s.space === space);
  return here.find((s) => s.pods.some((p) => name.startsWith(p))) ?? here.find((s) => s.pods.length === 0);
}

export function share(spots: Spot[], parts: Part[]): Map<string, Share> {
  const all = new Map<string, Share>(spots.map((s) => [s.id, { pods: [], asleep: [], sealed: false }]));
  for (const part of parts) {
    for (const pod of part.pods) {
      const spot = owner(spots, part.name, pod.name);
      if (spot) all.get(spot.id)!.pods.push(pod);
    }
    for (const name of part.asleep) {
      const spot = owner(spots, part.name, name);
      if (spot) all.get(spot.id)!.asleep.push(name);
    }
    if (part.sealed) for (const spot of spots) if (spot.space === part.name) all.get(spot.id)!.sealed = true;
  }
  return all;
}

// The letters that Kubernetes makes names with. It leaves out those that could make words.
const chance = "[bcdf-hj-np-tv-xz2456789]";
const endings = [new RegExp(`-(${chance}{6,10}|[0-9a-f]{8})-${chance}{5}$`), new RegExp(`-${chance}{5}$`), /-\d+$/];

/** The name of a pod without what makes it different from its copies. */
export function workload(name: string): string {
  for (const ending of endings) if (ending.test(name)) return name.replace(ending, "");
  return name;
}

export type Row = { name: string; pods: Pod[]; memory: number | null; since: number | null; restarts: number };

/** Copies of the same program are one row. */
export function rows(pods: Pod[]): Row[] {
  const all = new Map<string, Pod[]>();
  for (const pod of pods) {
    const name = workload(pod.name);
    all.set(name, [...all.get(name) ?? [], pod]);
  }
  return [...all].map(([name, pods]) => {
    const memory = pods.flatMap((p) => p.memory ?? []), since = pods.flatMap((p) => p.since ?? []);
    return {
      name, pods, restarts: pods.reduce((n, p) => n + p.restarts, 0),
      memory: memory.length ? memory.reduce((a, b) => a + b, 0) : null, since: since.length ? Math.min(...since) : null,
    };
  });
}

export function size(mib: number | null): string {
  if (mib === null) return "";
  return mib < 1000 ? `${mib} MiB` : `${(mib / 1024).toFixed(1)} GiB`;
}

/** How many there are, and where. */
export function summary({ parts, others }: Pick<Panel, "parts" | "others">): string {
  const pods = parts.flatMap((p) => p.pods).filter((p) => p.state !== "stopping"), asleep = parts.reduce((n, p) => n + p.asleep.length, 0);
  const on = (name: string) => pods.filter((p) => p.on === name).length, round = on("cachyos"), square = on("tux");
  const where = round && square ? `${round} of them ${round === 1 ? "is" : "are"} round, and ${square} ${square === 1 ? "is" : "are"} square.`
    : round ? "They're all round, because everything runs on cachyos right now." : square ? "They're all square, because everything runs on tux right now." : "";
  return [
    `${many(pods.length, "block")} right now.`, where,
    asleep ? `${many(asleep, "app is", "apps are")} asleep until ${asleep === 1 ? "it's" : "they're"} needed.` : "",
    others ? `There ${others === 1 ? "is" : "are"} ${many(others, "more pod that isn't", "more pods that aren't")} drawn, since ${others === 1 ? "it belongs" : "they belong"} to Falco or to projects that I don't show here.` : "",
  ].filter(Boolean).join(" ");
}

/** Where a part runs, and what it takes. */
export function where({ pods, asleep, sealed }: Share): string {
  if (sealed) return "Not drawn";
  const here = pods.filter((p) => p.state !== "stopping"), on = (name: string) => here.filter((p) => p.on === name).length, a = on("cachyos"), b = on("tux");
  if (!here.length) return asleep.length ? "Asleep right now" : "Not there right now";
  const memory = here.flatMap((p) => p.memory ?? []).reduce((x, y) => x + y, 0);
  return [[a ? `${a} on cachyos` : "", b ? `${b} on tux` : ""].filter(Boolean).join(" and "), memory ? `${size(memory)} of memory` : ""].filter(Boolean).join(", ");
}

/** What the last look around has found in the glass box. */
export function boxed(panel: Panel | null): Lamp[] | null {
  const box = panel?.parts.find((p) => p.name === "glovebox");
  return box?.pods.map((p) => ({ id: p.name.slice(-5), on: p.on, state: p.on === "" ? "waiting" : p.state, version: "" })) ?? null;
}

/** How long something has been going on. */
export function span(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 100) return many(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 48) return many(hours, "hour");
  const days = Math.round(hours / 24);
  return days < 90 ? many(days, "day") : many(Math.round(days / 30.4), "month");
}
