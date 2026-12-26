// Which pods belong to which part of the map, and what there's to say about them.
import type { Panel, Part, Pod } from "./protocol.ts";
import { many } from "./words.ts";

/** A part of the map. With `pods`, it only has those whose names begin like that. */
export type Spot = { id: string; space: string; pods: string[] };
export type Share = { pods: Pod[]; asleep: string[]; sealed: boolean };

export function share(spots: Spot[], parts: Part[]): Map<string, Share> {
  const all = new Map<string, Share>(spots.map((s) => [s.id, { pods: [], asleep: [], sealed: false }]));
  const owner = (space: string, name: string) => {
    const here = spots.filter((s) => s.space === space);
    return here.find((s) => s.pods.some((p) => name.startsWith(p))) ?? here.find((s) => s.pods.length === 0);
  };
  for (const part of parts) {
    for (const pod of part.pods) {
      const spot = owner(part.name, pod.name);
      if (spot) all.get(spot.id)!.pods.push(pod);
    }
    for (const name of part.asleep) {
      const spot = owner(part.name, name);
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

/** Says what the wall shows. */
export function summary({ parts, others }: Pick<Panel, "parts" | "others">): string {
  const pods = parts.flatMap((p) => p.pods).filter((p) => p.state !== "stopping"), asleep = parts.reduce((n, p) => n + p.asleep.length, 0);
  const on = (name: string) => pods.filter((p) => p.on === name).length, round = on("cachyos"), square = on("tux");
  const where = round && square ? `The ${round} round ${round === 1 ? "one runs" : "ones run"} on cachyos, and the ${square} square ${square === 1 ? "one" : "ones"} on tux.`
    : round ? "They're all round, because everything runs on cachyos right now." : square ? "They're all square, because everything runs on tux right now." : "";
  return [
    `${many(pods.length, "lamp is", "lamps are")} on. Each one is a pod, which is a program, or a few that belong together.`, where,
    asleep ? `${many(asleep, "app is", "apps are")} asleep until somebody needs ${asleep === 1 ? "it" : "them"}.` : "",
    others ? `${many(others, "more pod belongs", "more pods belong")} to Falco, or to projects that I don't show here.` : "",
  ].filter(Boolean).join(" ");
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
