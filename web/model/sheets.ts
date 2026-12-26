// The layers on top of the laptops, and the blocks that stand on them.
import { sheet, type Block, type Seat } from "./arrange.ts";
import { ink, lighter, mix, paper, tint } from "./ink.ts";
import { homes } from "./laptops.ts";
import type { Pen } from "./pen.ts";
import { between, limit, rounded, smooth, type Outline, type Place } from "./space.ts";

export type Sheet = { id: string; name: string; color: string; blocks: Block[] };
/** How much of a block there is, from 0 to 1, how far it has been pulled out, and whether it's only its edges. */
export type Growth = { size: number; up: number; wire: boolean };
/** What to draw a block with: how well it can be seen, and what's in the way. */
export type Spot = { key: string; part: string; x: number; y: number; r: number };

const wide = rounded(sheet.w, sheet.d, 2), single = { cachyos: rounded(homes.cachyos.w, homes.cachyos.d, 1.6), tux: rounded(homes.tux.w, homes.tux.d, 1.1) };

/** A sheet of colored acrylic. */
export function acrylic(pen: Pen, outline: Outline, place: Place, w: number, d: number, color: string, thick = sheet.thick) {
  const [x, y, z] = place;
  pen.slab(outline, x, y, z, thick, color, { top: lighter(color, 0.26, 0.74), side: 0.9 });
  // Two streaks of light, from the back edge to the front
  pen.on([x, y, z + thick], (c) => {
    c.fillStyle = "rgba(255,255,255,.2)";
    c.beginPath();
    for (const [from, long] of [[0.17, 0.1], [0.3, 0.025]] as const) {
      const a = w * (from - 0.5), b = w * long, lean = d * 0.55, h = d / 2 - 0.35;
      c.moveTo(a + lean / 2, -h); c.lineTo(a + b + lean / 2, -h); c.lineTo(a + b - lean / 2, h); c.lineTo(a - lean / 2, h); c.closePath();
    }
    c.fill();
  });
}

export function plain(pen: Pen, { name, color }: Pick<Sheet, "name" | "color">, z: number) {
  acrylic(pen, wide, [0, 0, z], sheet.w, sheet.d, color);
  pen.write(name, [0, sheet.name, z + sheet.thick], 3.1);
}

/** NixOS is on each laptop by itself. Below it are the versions from before, of which nothing is thrown away. */
export function system(pen: Pen, { name, color }: Pick<Sheet, "name" | "color">, z: number, before: number) {
  for (const home of [homes.tux, homes.cachyos]) {
    const outline = home === homes.tux ? single.tux : single.cachyos;
    if (before > 0.01) {
      const seen = pen.see;
      for (let i = 3; i > 0; i--) {
        pen.see = seen * before * (0.5 - i * 0.1);
        pen.shape(outline.map(([x, y]): Place => [home.x + x, y, z - i * 1.9 * before]), mix(color, paper, 0.3, 0.5), ink, 0.8);
      }
      pen.see = seen;
    }
    acrylic(pen, outline, [home.x, 0, z], home.w, home.d, color);
    pen.write(name, [home.x, 0, z + sheet.thick], 3.4);
  }
}

/** A dark film under some blocks, because they belong to something else as well. */
export function film(pen: Pen, seats: Pick<Seat, "x" | "y" | "w">[], z: number, color: string) {
  pen.on([0, 0, z], (c) => {
    for (const [more, fill] of [[0.3, ink], [0, color]] as const) {
      c.fillStyle = fill;
      c.beginPath();
      for (const { x, y, w } of seats) { const r = w * 0.63 + more; c.rect(x - r, y - r, r * 2, r * 2); }
      c.fill();
    }
  });
}

const tones = [0.02, 0.42, 0.22];

export type Crew = {
  /** Where each block is right now, and how well it can be seen. */
  blocks: { block: Block; x: number; y: number; w: number; h: number; see: number; color: string }[];
  z: number;
};

/** Everything that stands on one sheet, the farthest first. */
export function blocks(pen: Pen, { blocks, z }: Crew, grown: Map<string, Growth>, faded: (part: string) => boolean, spots: Spot[] | null) {
  const { eye } = pen, seen = pen.see;
  const list = blocks.toSorted((a, b) => eye.near(a.x, a.y) - eye.near(b.x, b.y));
  for (const { block, x, y, w, h: full, see } of list) {
    const g = grown.get(block.key) ?? { size: 1, up: 0, wire: false }, h = full * g.size;
    if (!block.there || g.size < 0.02 || g.up > 2) continue;
    pen.see = seen * see * (faded(block.part) ? 0.1 : 1) * (1 - g.up / 2);
    pen.shade(x, y, z, w, h, block.round, "rgba(12,13,16,.17)");
  }
  for (const { block, x, y, w, h: full, see, color } of list) {
    const g = grown.get(block.key) ?? { size: 1, up: 0, wire: false };
    if (g.size < 0.02) continue;
    const h = full * g.size, low = z + g.up, away = faded(block.part);
    pen.see = seen * see * (away ? 0.2 : 1) * Math.max(0, 1 - g.up / 9);
    if (pen.see < 0.01) continue;
    if (!block.there || g.wire) {
      // Nobody's home. That's only a line on the sheet, or the edges of what will be there.
      pen.c.setLineDash([2.6, 2.2]);
      if (block.round) pen.can(x, y, low, w / 2, h, null, { width: 0.8 });
      else if (block.there) pen.box(x, y, low, w, w, h, null, { width: 0.8 });
      else pen.shape(nook(w).map(([px, py]): Place => [x + px, y + py, z]), null, ink, 0.8);
      pen.c.setLineDash([]);
    } else {
      const own = block.tone < 0 ? color : tint(color, tones[block.tone % 3]!), width = w * eye.scale > 13 ? 0.95 : 0.7;
      if (block.round) pen.can(x, y, low, w / 2, h, own, { width }); else pen.box(x, y, low, w, w, h, own, { width });
    }
    if (spots && pen.see > 0.5 && g.up < 1) {
      const [px, py] = eye.at(x, y, low + h / 2);
      spots.push({ key: block.key, part: block.part, x: px, y: py, r: Math.max(w, h * 0.8) * eye.scale * 0.6 });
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

/** Where a block is on its way from the town to its own sheet. */
export function moving({ own, town }: Block, sorted: number): Seat {
  const t = smooth(limit(sorted));
  return { x: between(town.x, own.x, t), y: between(town.y, own.y, t), w: between(town.w, own.w, t), h: between(town.h, own.h, t) };
}
