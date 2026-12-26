// Gives every pod its place: one on the sheet of its layer, and one in the town that all of
// them make up on the Kubernetes sheet before they're sorted.
import { workload } from "../live/pods.ts";
import type { Pod } from "../live/protocol.ts";
import { isHome, type Home } from "./laptops.ts";
import { around, circle, plans, type Room } from "./plans.ts";

export type Seat = { x: number; y: number; w: number; h: number };
export type Block = {
  key: string;
  part: string;
  /** Parts next to each other don't have the same tone. */
  tone: number;
  /** Round on one laptop, square on the other one. */
  round: boolean;
  /** Whether it runs, or is only a place for something that doesn't. */
  there: boolean;
  /** What it's cut into on its own sheet, if its program has a logo. */
  logo: string;
  own: Seat;
  town: Seat;
};
/** The pods of a part. The logo stands for the program with the name `face`, or else for the one that needs the most memory. */
export type Crowd = { part: string; pods: Pod[]; asleep: string[]; logo?: string; face?: string; signs?: Record<string, string> };
export type Layer = { id: string; crowds: Crowd[] };

/** The two halves of the town. The one of tux is smaller, since the ship gets narrower there. */
const halves = { cachyos: { x: -20, w: 33, d: 20.4, y: -2.6 }, tux: { x: 17, w: 30, d: 20.4, y: -2.6 } }, nowhere: Seat = { x: 0, y: 0, w: 3, h: 0 };

/** As high as the memory that it needs. A program with a gigabyte isn't ten times as high as one with a hundred megabytes, or the small ones couldn't be seen. */
export function height(memory: number | null): number {
  return 0.8 + Math.min(11, 2.5 * Math.sqrt((memory ?? 30) / 100));
}

/** Rows of places in a room, as big as they can be. The last row is centered. */
export function grid(n: number, biggest: number, { x, y, w, d }: Room): Omit<Seat, "h">[] {
  if (!n) return [];
  let size = biggest;
  while (Math.floor(w / size) * Math.floor(d / size) < n) size *= 0.985;
  const cols = Math.min(n, Math.floor(w / size)), rows = Math.ceil(n / cols), deep = Math.min(size, d / rows);
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols), here = row === rows - 1 ? n - row * cols : cols;
    return { x: x + (i % cols - (here - 1) / 2) * size, y: y + (row - (rows - 1) / 2) * deep, w: size * 0.8 };
  });
}

const homeOf = (pod: Pod): Home => isHome(pod.on) ? pod.on : "cachyos";
/** The blocks of all layers. */
export function arrange(layers: Layer[]): Map<string, Block[]> {
  const all = new Map<string, Block[]>(), town: Record<Home, Block[]> = { cachyos: [], tux: [] }, asleep: Block[] = [];
  for (const { id, crowds } of layers) {
    const list = crowds.flatMap((crowd, tone) => {
      const pods = crowd.pods.filter((p) => p.state !== "stopping").toSorted((a, b) => (b.memory ?? 0) - (a.memory ?? 0) || (a.name < b.name ? -1 : 1));
      const { part } = crowd, blocks = pods.map((pod): Block => {
        const seat = { ...nowhere, h: height(pod.memory) };
        return { key: pod.name, part, tone, round: homeOf(pod) === "cachyos", there: true, logo: "", own: seat, town: seat };
      });
      for (const name of crowd.asleep) blocks.push({ key: `asleep-${part}-${name}`, part, tone, round: false, there: false, logo: "", own: nowhere, town: nowhere });
      return seat(blocks, crowd);
    });
    all.set(id, list);
    // In the town, each laptop has its half. Whatever sleeps lies between them, because it's on neither.
    for (const block of list) (block.there ? town[block.round ? "cachyos" : "tux"] : asleep).push(block);
  }
  for (const home of ["cachyos", "tux"] as const) {
    const seats = grid(town[home].length, 5.2, halves[home]);
    for (const [i, block] of town[home].entries()) block.town = { ...seats[i]!, h: block.own.h * 0.74 };
  }
  const { d, y } = halves.tux, deep = Math.min(4.2, d / Math.max(1, asleep.length));
  for (const [i, block] of asleep.entries()) block.town = { x: -1, y: y + (i - (asleep.length - 1) / 2) * deep, w: Math.min(3.2, deep * 0.8), h: 0 };
  return all;
}

/** Gives the blocks of one part their places on the sheet: the one with the logo in the place that's made for it, and the others around it. */
function seat(blocks: Block[], { part, logo = "", face = "", signs = {} }: Crowd): Block[] {
  const plan = plans[part], name = (b: Block) => b.there ? workload(b.key) : b.key.slice(`asleep-${part}-`.length);
  // Of several copies, it's always the same one, however much memory they need.
  const main = blocks.filter((b) => name(b) === face).toSorted((a, b) => Number(b.round) - Number(a.round) || (a.key < b.key ? -1 : 1))[0] ?? blocks[0];
  if (!plan || !main) return blocks;
  for (const block of blocks) block.logo = name(block) === name(main) ? logo : signs[name(block)] ?? "";
  main.own = { x: plan.at[0], y: plan.at[1], w: plan.size, h: main.own.h };
  const { at, size, crew = { x: at[0], y: at[1], w: size * 2, d: size * 2 }, ring, big = 4 } = plan;
  // The highest ones stand behind the others, or nobody would see those. A few megabytes more don't change that.
  const others = blocks.filter((b) => b !== main).toSorted((a, b) => Math.round(b.own.h / 1.4) - Math.round(a.own.h / 1.4) || (a.key < b.key ? -1 : 1));
  const seats = (ring ? circle(others.length, at, ring, big) : around(others.length, crew, at, size, big)).toSorted((a, b) => (b.x - a.x) * 0.72 + (a.y - b.y) * 0.7);
  for (const [i, block] of others.entries()) if (seats[i]) block.own = { ...seats[i], h: block.own.h };
  return [main, ...others];
}

/** A bit of the way from one place to another one, and how much of it is left. */
export function slide(from: Seat, to: Seat, by: number): [Seat, number] {
  const go = (a: number, b: number) => a + (b - a) * by;
  return [{ x: go(from.x, to.x), y: go(from.y, to.y), w: go(from.w, to.w), h: go(from.h, to.h) }, Math.abs(to.x - from.x) + Math.abs(to.y - from.y) + Math.abs(to.w - from.w) + Math.abs(to.h - from.h)];
}

/** Empty places, for when nobody knows what runs where. */
export function empty(layers: { id: string; parts: { id: string; usual: number; logo?: string }[] }[]): Map<string, Block[]> {
  return new Map(layers.map(({ id, parts }) => [id, parts.flatMap((p, tone) => {
    const blocks = Array.from({ length: p.usual }, (_, i): Block => ({ key: `${p.id}-${i}`, part: p.id, tone, round: false, there: false, logo: "", own: nowhere, town: nowhere }));
    // One of the guards is never drawn, so there's no place for it.
    if (p.logo && !plans[p.id]) return [];
    const [main, ...others] = seat(blocks, { part: p.id, pods: [], asleep: [], logo: p.logo });
    for (const block of others) block.logo = "";
    return [main!, ...others];
  })]));
}
