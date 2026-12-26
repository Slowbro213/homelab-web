// The logos of what runs here. Each one can be cut out of a sheet, and becomes as thick as the block that it stands for.
import { ink, lighter, wall } from "./ink.ts";
import type { Pen } from "./pen.ts";
import { walls, type Place, type Point } from "./space.ts";

/** The walls below a part of the edge: from one corner to another one, with so much light on them. */
type Band = { from: number; to: number; light: number };
/** Most walls have so much light on them. */
const usual = 0.5;
export type Logo = {
  /** The line along which it's cut, on a grid of 24 around its middle, and what's printed on it. */
  edge: Point[]; print: Path2D; rule: CanvasFillRule;
  /** The walls that one can see, the farthest first. A logo always faces the viewer, so these stay the same. */
  sides: { from: number; to: number; bands: Band[] }[];
  /** The same with fewer corners, for when it's so small that nobody could see the others. */
  small: Pick<Logo, "edge" | "sides">;
};
/** A logo that's narrower than this, in pixels, is a small one. */
const little = 30;

/** Reads an edge, which is written as one corner and then the steps to all others. */
export function edgeOf(path: string): Point[] {
  const numbers = [...path.matchAll(/-?\d*\.?\d+/g)].map(Number);
  let [x, y] = [0, 0];
  return Array.from({ length: numbers.length / 2 }, (_, i) => [x += numbers[i * 2]!, y += numbers[i * 2 + 1]!]);
}

/** Leaves out every corner that's hardly one. */
export function fewer(edge: Point[], least = 0.32): Point[] {
  const keep = (from: number, to: number): Point[] => {
    const [a, b] = [edge[from]!, edge[to % edge.length]!], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let far = least, at = 0;
    for (let i = from + 1; i < to; i++) {
      const [x, y] = edge[i]!, off = long < 0.01 ? Math.hypot(x - a[0], y - a[1]) : Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / long;
      if (off > far) [far, at] = [off, i];
    }
    return at ? [...keep(from, at), ...keep(at, to)] : [a];
  };
  // It starts with the two corners that are the farthest from each other, more or less.
  let half = 1;
  for (const [i, [x, y]] of edge.entries()) if (Math.hypot(x - edge[0]![0], y - edge[0]![1]) > Math.hypot(edge[half]![0] - edge[0]![0], edge[half]![1] - edge[0]![1])) half = i;
  return [...keep(0, half), ...keep(half, edge.length)];
}

/** Makes something to draw out of a logo's edge and what's printed on it. */
export function cut(edge: Point[], print: Path2D, rule: CanvasFillRule): Logo {
  const small = fewer(edge);
  return { edge, print, rule, sides: sides(edge), small: { edge: small, sides: sides(small) } };
}

export function sides(edge: Point[]): Logo["sides"] {
  const n = edge.length, facing = walls(edge), front = facing.map(([, y]) => y > 0.001), all: (Logo["sides"][number] & { near: number })[] = [];
  for (let from = 0; from < n; from++) {
    if (!front[from] || front[(from + n - 1) % n]) continue;
    const bands: Band[] = [];
    let to = from, near = 0;
    for (; to - from < n && front[to % n]; to++) {
      const [x, y] = facing[to % n]!, light = Math.round((0.5 + 0.5 * (-0.92 * x + 0.3 * y)) * 4) / 4, last = bands.at(-1);
      if (last?.light === light) last.to = to + 1; else bands.push({ from: to, to: to + 1, light });
      near += edge[to % n]![1];
    }
    all.push({ from, to, bands: bands.filter((b) => b.light !== usual), near: near / (to - from) });
  }
  return all.toSorted((a, b) => a.near - b.near).map(({ from, to, bands }) => ({ from, to, bands }));
}

/** A logo that stands on something. Without a height, it only lies there as a line. */
export function piece(pen: Pen, logo: Logo, [x, y, z]: Place, size: number, h: number, color: string, width: number) {
  const { eye } = pen, s = eye.scale, k = size / 24 * s, [px, low] = eye.at(x, y, z), drop = h * eye.steep * s, high = low - drop, tiny = k * 24 < little, { edge, sides } = tiny ? logo.small : logo, n = edge.length;
  const at = (i: number, down = 0): Point => { const [ex, ey] = edge[i % n]!; return [px + ex * k, high + ey * eye.flat * k + down]; };
  const some = (from: number, to: number, down = 0) => Array.from({ length: to - from + 1 }, (_, i) => at(from + i, down));
  if (drop > 0.5) {
    const side = (from: number, to: number) => [...some(from, to), ...some(from, to, drop).toReversed()], line = (from: number, to: number) => [at(from), ...some(from, to, drop), at(to)];
    // On something small, nobody could see from where the light comes.
    if (tiny) {
      pen.all(sides.map(({ from, to }) => side(from, to)), wall(color, 0.4));
      pen.all(sides.map(({ from, to }) => line(from, to)), null, ink, width, false);
    } else for (const { from, to, bands } of sides) {
      pen.paint(side(from, to), wall(color, usual), null);
      for (const band of bands) pen.paint(side(band.from, band.to), wall(color, band.light), null);
      pen.line(line(from, to), width);
    }
  }
  pen.paint(some(0, n - 1), lighter(color, 0.62), ink, width);
  print(pen, logo, [px, high], k);
}

/** What's printed on it, for whoever looks from here. */
export function print(pen: Pen, logo: Logo, [px, py]: Point, k: number, color = ink) {
  const { c, density, eye } = pen;
  c.save();
  c.setTransform(density * k, 0, 0, density * k * eye.flat, density * px, density * py);
  c.fillStyle = color;
  c.fill(logo.print, logo.rule);
  c.restore();
}

/** Only its outline, for something that isn't running. */
export function outline(pen: Pen, logo: Logo, place: Place, size: number, see: number) {
  const k = size / 24 * pen.eye.scale, [px, py] = pen.eye.at(...place), seen = pen.see;
  pen.c.setLineDash([2.6, 2.2]);
  pen.paint((k * 24 < little ? logo.small : logo).edge.map(([x, y]): Point => [px + x * k, py + y * pen.eye.flat * k]), "rgba(255,255,255,.34)", ink, 0.8);
  pen.c.setLineDash([]);
  pen.see = seen * see;
  print(pen, logo, [px, py], k);
  pen.see = seen;
}
