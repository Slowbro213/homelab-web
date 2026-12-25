// Which pods belong to which part of the map, and what there's to say about them.
import type { Part, Pod } from "./protocol.ts";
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

/** How long something has been going on. */
export function span(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 100) return many(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 48) return many(hours, "hour");
  const days = Math.round(hours / 24);
  return days < 90 ? many(days, "day") : many(Math.round(days / 30.4), "month");
}
