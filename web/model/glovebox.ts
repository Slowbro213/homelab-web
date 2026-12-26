// The sheet that's only here for visitors: keyhole, and a glass box with the three programs that they may break.
import type { Lamp } from "../live/protocol.ts";
import type { Block } from "./arrange.ts";
import { ink, lighter, mix, paper } from "./ink.ts";
import { isHome, type Home } from "./laptops.ts";
import type { Pen } from "./pen.ts";
import type { Side } from "./scenes.ts";
import { rounded, type Place, type Point } from "./space.ts";

/** The glass box, in the middle of the sheet. Its left half is on cachyos, and its right half on tux. */
export const box = { w: 37, d: 21.4, y: -2, h: 14 };

/** How big the three are drawn. They're the ones that matter here, so it's not by their memory. */
export const lamp = { w: 6.3, h: 8.6 };

/** Where they stand. There are never more than eight, and nearly always three. */
const spots = [[13.2, 2.9], [5.4, -6.8], [13.2, -6.8], [5.4, 2.9]] as const;

/** Whoever stands somewhere stays there until it's gone, and for a moment after that. */
export class Seats {
  #taken = new Map<string, { lamp: Lamp; home: Home; n: number; left: number | null }>();

  /** Lets in who's new, and remembers since when somebody is gone. Without news, nobody is there. */
  place(lamps: Lamp[] | null, now: number) {
    if (!lamps) return this.#taken.clear();
    for (const lamp of lamps) {
      const known = this.#taken.get(lamp.id);
      if (known) { known.lamp = lamp; known.left = null; continue; }
      if (!isHome(lamp.on)) continue; // it has no laptop yet
      const used = new Set([...this.#taken.values()].filter((t) => t.home === lamp.on).map((t) => t.n));
      let n = 0;
      while (used.has(n)) n++;
      this.#taken.set(lamp.id, { lamp, home: lamp.on, n, left: null });
    }
    for (const [id, taken] of this.#taken) if (!lamps.some((l) => l.id === id)) taken.left ??= now;
  }

  /** Forgets those who have been gone for a while. Says whether there were any. */
  clear(now: number, after = 900): boolean {
    let some = false;
    for (const [id, { left }] of this.#taken) if (left !== null && now - left > after) some = this.#taken.delete(id);
    return some;
  }

  get all(): { lamp: Lamp; home: Home; x: number; y: number; gone: boolean }[] {
    return [...this.#taken.values()].map(({ lamp, home, n, left }) => {
      const [x, y] = spots[n] ?? [9.3, -2];
      return { lamp, home, x: home === "cachyos" ? -x : x, y, gone: left !== null };
    });
  }
}

/** Keyhole's programs have places of their own next to the box, on whichever laptop they run. */
const places: Record<string, { x: number; right?: number; y: number; w: number; h: number; name: string; aside?: number }> = {
  keyhole: { x: 35.8, y: 5.4, w: 8.4, h: 5.6, name: "keyhole" },
  // Keyhole would hide its name on the right, and the line down to the cluster would go through it.
  lookout: { x: 38.4, right: 32, y: -9.8, w: 5, h: 3.4, name: "lookout", aside: 1.5 },
  glove: { x: 23.6, y: 5.6, w: 5, h: 3.4, name: "glove" },
};
export function place(program: string, home: Home): { x: number; y: number; w: number; h: number; name: string } | null {
  const it = places[program];
  return it ? { ...it, x: home === "cachyos" ? -it.x : it.right ?? it.x } : null;
}

/** Where some parts want to be on other sheets, so that lines to them are short. */
export const near: Record<string, Point> = { tunnel: [-19, 4.5], traefik: [14, 4] };

const programs = Object.keys(places);

/** Gives the blocks on this sheet the places that are made for them. */
export function settle(blocks: Block[], seats: Seats) {
  const box = new Map(seats.all.map((s) => [s.lamp.id, s])), count = new Map<string, number>();
  for (const block of blocks) {
    const { part, there } = block, n = count.get(part) ?? 0, it = box.get(block.key);
    count.set(part, n + 1);
    block.tone = -1;
    if (it) block.own = { x: it.x, y: it.y, ...lamp };
    else if (part === "glovebox") block.own = { x: (n ? 1 : -1) * spots[Math.max(0, n - 1)]![0], y: spots[Math.max(0, n - 1)]![1], ...lamp };
    else {
      // While nobody knows what runs where, there are empty places for them on the left.
      const program = there ? programs.find((p) => block.key.startsWith(p)) : programs[n];
      const at = program && place(program, there && !block.round ? "tux" : "cachyos");
      if (at) block.own = { x: at.x, y: at.y, w: at.w, h: at.h };
    }
  }
}

/** On which side of the sheet keyhole's programs are: -1 is the left, 1 is the right, and 0 is both. */
export function side(blocks: Block[]): Side {
  const right = blocks.filter((b) => b.part === "keyhole").map((b) => b.own.x > 0);
  return !right.includes(true) ? -1 : right.includes(false) ? 0 : 1;
}

/** What's written on the sheet next to each program, and what's on top of it. */
export function names(pen: Pen, blocks: { block: Block; x: number; y: number; w: number; see: number }[], z: number, high: (key: string) => number) {
  const seen = pen.see;
  for (const { block, x, y, w, see } of blocks) {
    const program = programs.find((p) => block.key.startsWith(p));
    if (!program || !block.there) continue;
    pen.see = seen * see;
    const { name, aside = 0 } = places[program]!;
    pen.write(name, [x + aside, y + w / 2 + 1.7, z], 2, { weight: 550 });
    const top: Place = [x, y, z + high(block.key)];
    if (program === "keyhole") hole(pen, top, w * 0.34);
    if (program === "lookout") pen.on(top, (c) => { c.fillStyle = ink; c.beginPath(); c.ellipse(0, 0, 1.7, 1, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = paper; c.beginPath(); c.arc(0, 0, 0.6, 0, Math.PI * 2); c.fill(); });
    if (program === "glove") pen.on(top, (c) => {
      c.fillStyle = ink;
      c.beginPath();
      for (const [px, py, long] of [[-1.15, -0.55, 1], [-0.45, -1.1, 1.5], [0.25, -1.1, 1.5], [0.95, -0.7, 1.1]] as const) c.roundRect(px, py, 0.5, long, 0.25);
      c.roundRect(-1.15, 0.05, 2.6, 1.35, 0.5);
      c.fill();
    });
  }
  pen.see = seen;
}

/** A keyhole that lies on something. */
export function hole(pen: Pen, at: Place, size: number, color = ink) {
  pen.on(at, (c) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(0, -size * 0.3, size * 0.44, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.moveTo(-size * 0.17, -size * 0.2); c.lineTo(size * 0.17, -size * 0.2); c.lineTo(size * 0.4, size * 0.78); c.lineTo(-size * 0.4, size * 0.78);
    c.closePath();
    c.fill();
  });
}

const foot = rounded(box.w, box.d, 0.01, 1);

/** The two walls behind the lamps, or the two in front of them. They're only as high as there's room for. */
export function glass(pen: Pen, z: number, room: number, color: string, front: boolean) {
  const { eye } = pen, { w, d, y } = box, h = Math.min(box.h, room), j = (eye.cos > 0 ? 1 : -1) * (front ? 1 : -1), i = (eye.sin > 0 ? 1 : -1) * (front ? 1 : -1);
  const pane = mix(color, paper, 0.25, front ? 0.16 : 0.34), a = w / 2, b = d / 2;
  if (!front) {
    pen.shape(foot.map(([px, py]): Place => [px, y + py, z]), lighter(color, 0.62, 0.7), ink, 0.9);
    // Between the two laptops
    pen.c.setLineDash([3, 3]);
    pen.shape([[0, y - b, z], [0, y + b, z]], null, ink, 0.7);
    pen.c.setLineDash([]);
  }
  pen.shape([[-a, y + j * b, z], [a, y + j * b, z], [a, y + j * b, z + h], [-a, y + j * b, z + h]], pane, ink, 1);
  pen.shape([[i * a, y - b, z], [i * a, y + b, z], [i * a, y + b, z + h], [i * a, y - b, z + h]], pane, ink, 1);
}
