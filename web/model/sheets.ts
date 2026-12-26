// The blocks that stand on the sheets.
import type { Block, Seat } from "./arrange.ts";
import { ink, tint } from "./ink.ts";
import { outline, piece, type Logo } from "./logos.ts";
import type { Pen } from "./pen.ts";
import { between, limit, rounded, smooth, type Outline, type Place } from "./space.ts";

export type Sheet = { id: string; name: string; color: string; blocks: Block[] };
/** How much of a block there is, from 0 to 1, how far it has been pulled out, and whether it's only its edges. */
export type Growth = { size: number; up: number; wire: boolean };
/** Something that one can tap on, and where that is. */
export type Spot = { key: string; part: string; x: number; y: number; r: number };
/** Where a block is right now. A logo comes out of it, as high as `tall`, while the rest becomes the plate that it stands on. */
export type Pose = Seat & { tall: number };

const tones = [0.02, 0.42, 0.22];
/** How thick that plate is, and how much bigger than the logo. It's still round or square, so that one can see where a pod runs. */
const plate = 0.6, wider = 1.2;

export type Crew = {
  /** The blocks, and how well each of them can be seen. */
  blocks: (Pose & { block: Block; see: number; color: string })[];
  z: number;
  logos: Map<string, Logo>;
};

/** Everything that stands on one sheet, the farthest first. */
export function blocks(pen: Pen, { blocks, z, logos }: Crew, grown: Map<string, Growth>, faded: (part: string) => boolean, spots: Spot[] | null) {
  const { eye } = pen, seen = pen.see;
  const list = blocks.toSorted((a, b) => eye.near(a.x, a.y) - eye.near(b.x, b.y));
  for (const { block, x, y, w, h, tall, see } of list) {
    const g = grown.get(block.key) ?? { size: 1, up: 0, wire: false };
    if (!block.there || g.size < 0.02 || g.up > 2) continue;
    pen.see = seen * see * (faded(block.part) ? 0.1 : 1) * (1 - g.up / 2);
    pen.shade(x, y, z, w, h * g.size, block.round, "rgba(12,13,16,.17)");
    if (tall * eye.scale > 8) pen.shade(x, y, z, w * 0.72, (h + tall) * g.size, true, "rgba(12,13,16,.12)");
  }
  for (const { block, x, y, w, h: low, tall, see, color } of list) {
    const g = grown.get(block.key) ?? { size: 1, up: 0, wire: false };
    if (g.size < 0.02) continue;
    const logo = tall > 0.05 || !block.there ? logos.get(block.logo) : undefined, h = low * g.size, at = z + g.up, size = w / wider;
    pen.see = seen * see * (faded(block.part) ? 0.2 : 1) * Math.max(0, 1 - g.up / 9);
    if (pen.see < 0.01) continue;
    const width = w * eye.scale > 13 ? 0.95 : 0.7;
    if (!block.there || g.wire) {
      // Nobody's home. That's only a line on the sheet, or the edges of what will be there.
      pen.c.setLineDash([2.6, 2.2]);
      if (block.round) pen.can(x, y, at, w / 2, h, null, { width: 0.8 });
      else if (block.there) pen.box(x, y, at, w, w, h, null, { width: 0.8 });
      else if (!logo) pen.shape(nook(w).map(([px, py]): Place => [x + px, y + py, z]), null, ink, 0.8);
      pen.c.setLineDash([]);
      if (logo) outline(pen, logo, [x, y, at + h], size, 0.5);
    } else {
      const own = block.tone < 0 ? color : tint(color, tones[block.tone % 3]!);
      if (block.round) pen.can(x, y, at, w / 2, h, own, { width }); else pen.box(x, y, at, w, w, h, own, { width });
      if (logo) piece(pen, logo, [x, y, at + h], size, tall * g.size, own, width);
    }
    if (spots && pen.see > 0.5 && g.up < 1) {
      const all = (low + tall) * g.size, [px, py] = eye.at(x, y, at + (logo ? all * 0.8 : all / 2));
      spots.push({ key: block.key, part: block.part, x: px, y: py, r: Math.max(w, all * 0.8) * eye.scale * 0.6 });
    }
  }
  pen.see = seen;
}

const nooks = new Map<number, Outline>();
function nook(w: number): Outline {
  const key = Math.round(w * 10);
  let known = nooks.get(key);
  if (!known) nooks.set(key, known = rounded(key / 10, key / 10, key / 34, 3));
  return known;
}

/** Where a block is on its way from the town to its own sheet. First it becomes the plate, and then its logo comes out. */
export function moving({ own, town, logo }: Block, sorted: number): Pose {
  const t = smooth(limit(sorted));
  return {
    x: between(town.x, own.x, t), y: between(town.y, own.y, t), w: between(town.w, own.w, t),
    h: logo ? between(town.h, own.h ? plate : 0, smooth(limit(sorted * 1.7))) : between(town.h, own.h, t),
    tall: logo ? own.h * smooth(limit(sorted * 1.8 - 0.8)) : 0,
  };
}

/** A dark film under some blocks, because they belong to something else as well. */
export function film(pen: Pen, seats: Pick<Seat, "x" | "y" | "w">[], z: number, color: string) {
  const more = 1.2, edge = (side: "x" | "y", way: 1 | -1) => way * Math.max(...seats.map((s) => way * s[side] + s.w / 2)) + way * more;
  const left = edge("x", -1), back = edge("y", -1);
  pen.on([0, 0, z], (c) => {
    c.beginPath();
    c.roundRect(left, back, edge("x", 1) - left, edge("y", 1) - back, 1.4);
    c.fillStyle = color;
    c.fill();
  });
}
