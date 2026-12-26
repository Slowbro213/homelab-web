// Gives every pod its place: one on the sheet of its layer, and one in the town that all of
// them make up on the Kubernetes sheet before they're sorted.
import type { Pod } from "../live/protocol.ts";
import { homes, isHome, type Home } from "./laptops.ts";
import type { Point } from "./space.ts";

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
  own: Seat;
  town: Seat;
};
/** The pods of a part. With `near`, they get the places next to that point, and with `together`, they stand in two rows at the back. */
export type Crowd = { part: string; pods: Pod[]; asleep: string[]; near?: Point; together?: boolean };
export type Layer = { id: string; crowds: Crowd[] };

/** A sheet, and the part of it on which blocks can stand. The strip in front has the name. */
export const sheet = { w: 84, d: 28, thick: 0.6, name: 11.7 };
const room = { w: 34, d: 20.4, y: -2.6 };

/** As high as the memory that it needs. A program with a gigabyte isn't ten times as high as one with a hundred megabytes, or the small ones couldn't be seen. */
export function height(memory: number | null): number {
  return 0.8 + Math.min(11, 2.5 * Math.sqrt((memory ?? 30) / 100));
}

/** Rows of places around a point, as big as they can be. The last row is centered. */
export function grid(n: number, x: number, biggest: number, { w, d, y } = room): Omit<Seat, "h">[] {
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

/** The blocks of all layers. Whatever sleeps lies between the laptops, because it's on neither of them. */
export function arrange(layers: Layer[]): Map<string, Block[]> {
  const all = new Map<string, Block[]>(layers.map((l) => [l.id, []])), town: Record<Home, Block[]> = { cachyos: [], tux: [] };
  for (const { id, crowds } of layers) {
    const blocks = all.get(id)!;
    for (const home of ["cachyos", "tux"] as const) {
      const here = crowds.flatMap(({ part, pods }, tone) => pods.filter((p) => p.state !== "stopping" && homeOf(p) === home)
        .toSorted((a, b) => (b.memory ?? 0) - (a.memory ?? 0) || (a.name < b.name ? -1 : 1)).map((pod) => ({ pod, part, tone })));
      const seats = grid(here.length, homes[home].x, 6.3), list: Block[] = [];
      for (const [i, { pod, part, tone }] of here.entries()) {
        const seat = { ...seats[i]!, h: height(pod.memory) };
        list.push({ key: pod.name, part, tone, round: home === "cachyos", there: true, own: seat, town: seat });
      }
      const settled = new Set<Block>();
      for (const { part, together } of crowds) if (together) rows(list, part, settled);
      for (const { part, near } of crowds) if (near) gather(list, part, near, settled);
      blocks.push(...list);
      town[home].push(...list);
    }
    const asleep = crowds.flatMap(({ part, asleep }, tone) => asleep.map((name) => ({ name, part, tone }))), deep = Math.min(4.2, room.d / Math.max(1, asleep.length));
    for (const [i, { name, part, tone }] of asleep.entries()) {
      const seat = { x: 0, y: room.y + (i - (asleep.length - 1) / 2) * deep, w: Math.min(3.2, deep * 0.8), h: 0 };
      blocks.push({ key: `asleep-${part}-${name}`, part, tone, round: false, there: false, own: seat, town: seat });
    }
  }
  for (const home of ["cachyos", "tux"] as const) {
    const seats = grid(town[home].length, homes[home].x, 5.4);
    for (const [i, block] of town[home].entries()) block.town = { ...seats[i]!, h: block.own.h * 0.74 };
  }
  return all;
}

/** Two blocks change places. They stay as high as they are. */
function swap(a: Block, b: Block) {
  if (a === b) return;
  [a.own, b.own] = [{ ...b.own, h: a.own.h }, { ...a.own, h: b.own.h }];
}

/** Lets a part change places with whoever stands where it should be. */
function gather(blocks: Block[], part: string, [x, y]: Point, settled: Set<Block>) {
  const far = (b: Block) => Math.hypot(b.own.x - x, b.own.y - y);
  for (const block of blocks.filter((b) => b.part === part)) {
    swap(block, blocks.filter((b) => !settled.has(b)).toSorted((a, b) => far(a) - far(b))[0]!);
    settled.add(block);
  }
}

/** Lets a part have the places on the left of the first rows, so that they make up a rectangle. */
function rows(blocks: Block[], part: string, settled: Set<Block>) {
  const mine = blocks.filter((b) => b.part === part), seats = blocks.map((b) => b.own), wide = seats.filter((s) => s.y === seats[0]!.y).length;
  const wanted = seats.filter((_, i) => i % wide < Math.ceil(mine.length / 2));
  for (const [i, block] of mine.entries()) {
    const { x, y } = wanted[i] ?? block.own;
    swap(block, blocks.find((b) => b.own.x === x && b.own.y === y)!);
    settled.add(block);
  }
}

/** A bit of the way from one place to another one, and how much of it is left. */
export function slide(from: Seat, to: Seat, by: number): [Seat, number] {
  const go = (a: number, b: number) => a + (b - a) * by;
  return [{ x: go(from.x, to.x), y: go(from.y, to.y), w: go(from.w, to.w), h: go(from.h, to.h) }, Math.abs(to.x - from.x) + Math.abs(to.y - from.y) + Math.abs(to.w - from.w) + Math.abs(to.h - from.h)];
}

/** Empty places, for when nobody knows what runs where. */
export function empty(layers: { id: string; parts: { id: string; usual: number }[] }[]): Map<string, Block[]> {
  return new Map(layers.map(({ id, parts }) => {
    const list = parts.flatMap((p, tone) => Array.from({ length: p.usual }, (_, i) => ({ key: `${p.id}-${i}`, part: p.id, tone })));
    const seats = grid(list.length, 0, 6.3, { ...room, w: 76 });
    return [id, list.map((it, i): Block => ({ ...it, round: false, there: false, own: { ...seats[i]!, h: 0 }, town: { ...seats[i]!, h: 0 } }))];
  }));
}
