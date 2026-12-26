// Draws what's in the model: boxes, cans, thick sheets, and text that lies on something.
import { ink, lighter, wall } from "./ink.ts";
import { Camera, hull, limit, walls, type Outline, type Place, type Point } from "./space.ts";

const facing = new WeakMap<Outline, Point[]>();

export class Pen {
  eye = new Camera();
  /** Pixels of the screen for a pixel of the page. */
  density = 1;
  c: CanvasRenderingContext2D;
  /** How well everything that's drawn now can be seen. */
  #see = 1;

  constructor(c: CanvasRenderingContext2D) { this.c = c; }

  get see() { return this.#see; }
  set see(see: number) { this.#see = this.c.globalAlpha = limit(see); }

  begin(width: number, height: number) {
    const { c, density } = this;
    c.setTransform(density, 0, 0, density, 0, 0);
    c.clearRect(0, 0, width, height);
    // Round corners take twice as long, and nobody could tell the difference on lines this thin.
    c.lineCap = "round";
    c.lineJoin = "miter";
    c.miterLimit = 2;
    this.see = 1;
  }

  trace(points: Point[], closed = true) {
    const { c } = this;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    if (closed) c.closePath();
  }

  /** Something with corners in space. */
  shape(places: Place[], fill: string | null, stroke: string | null = ink, width = 0.9) {
    this.paint(places.map(([x, y, z]) => this.eye.at(x, y, z)), fill, stroke, width);
  }

  paint(points: Point[], fill: string | null, stroke: string | null = ink, width = 0.9) {
    const { c } = this;
    this.trace(points);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
  }

  /** Several shapes in the same color. That's much faster than one after another. */
  all(shapes: Point[][], fill: string | null, stroke: string | null = null, width = 0.9, closed = true) {
    const { c } = this;
    c.beginPath();
    for (const points of shapes) {
      for (const [i, [x, y]] of points.entries()) if (i) c.lineTo(x, y); else c.moveTo(x, y);
      if (closed) c.closePath();
    }
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
  }

  line(points: Point[], width = 1.2, color = ink) {
    const { c } = this;
    this.trace(points, false);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  /** A box that stands on z. Without a color, it's only its edges. */
  box(x: number, y: number, z: number, w: number, d: number, h: number, color: string | null, { top = color ? lighter(color, 0.12) : null, width = 0.9, stroke = ink as string | null } = {}) {
    const { eye } = this, a = w / 2, b = d / 2, p = (i: number, j: number, k: number) => eye.at(x + i * a, y + j * b, z + k * h);
    if (h * eye.scale > 0.4) {
      const j = eye.cos > 0 ? 1 : -1, i = eye.sin > 0 ? 1 : -1;
      if (Math.abs(eye.cos) > 0.01) this.paint([p(-1, j, 0), p(1, j, 0), p(1, j, 1), p(-1, j, 1)], color && wall(color, eye.light(0, j)), stroke, width);
      if (Math.abs(eye.sin) > 0.01) this.paint([p(i, -1, 0), p(i, 1, 0), p(i, 1, 1), p(i, -1, 1)], color && wall(color, eye.light(i, 0)), stroke, width);
    }
    this.paint([p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)], top, stroke, width);
  }

  /** A can that stands on z. */
  can(x: number, y: number, z: number, r: number, h: number, color: string | null, { top = color ? lighter(color, 0.12) : null, width = 0.9, stroke = ink as string | null } = {}) {
    const { c, eye } = this, s = eye.scale, [px, low] = eye.at(x, y, z), high = low - h * eye.steep * s, rx = r * s, ry = rx * eye.flat;
    c.lineWidth = width;
    if (stroke) c.strokeStyle = stroke;
    if (h * s > 0.4) {
      const side = (from: number) => {
        // From somewhere on its front to its right edge, where there's less light.
        const a = Math.acos(from);
        c.beginPath();
        c.moveTo(px + rx * from, high + Math.sin(a) * ry);
        c.ellipse(px, low, rx, ry, 0, a, 0, true);
        c.lineTo(px + rx, high);
        c.ellipse(px, high, rx, ry, 0, 0, a);
        c.closePath();
      };
      if (color) {
        side(-1);
        c.fillStyle = wall(color, 0.92);
        c.fill();
        if (rx > 2.5) { side(-0.1); c.fillStyle = wall(color, 0.5); c.fill(); }
        if (rx > 5) { side(0.62); c.fillStyle = wall(color, 0.12); c.fill(); }
      }
      if (stroke) {
        c.beginPath();
        c.moveTo(px - rx, high);
        c.lineTo(px - rx, low);
        c.ellipse(px, low, rx, ry, 0, Math.PI, 0, true);
        c.lineTo(px + rx, high);
        c.stroke();
      }
    }
    c.beginPath();
    c.ellipse(px, high, rx, ry, 0, 0, Math.PI * 2);
    if (top) { c.fillStyle = top; c.fill(); }
    if (stroke) c.stroke();
  }

  /** Something thick with any outline: a sheet, a laptop, a cloud. */
  slab(outline: Outline, x: number, y: number, z: number, h: number, color: string, { top = lighter(color, 0.12) as string | null, side = 1, width = 1.1, stroke = ink as string | null, soft = false } = {}) {
    const { eye } = this, n = outline.length, drop = h * eye.steep * eye.scale;
    const edge = outline.map(([px, py]) => eye.at(x + px, y + py, z + h));
    if (drop > 0.5) {
      let normals = facing.get(outline);
      if (!normals) facing.set(outline, normals = walls(outline));
      const front = normals.map(([nx, ny]) => eye.near(nx, ny) > 0.001), sides: Point[][] = [], lines: Point[][] = [];
      // Every part of the edge that faces the viewer has a wall under it.
      for (let i = 0; i < n; i++) {
        if (!front[i] || front[(i + n - 1) % n]) continue;
        let long = 0;
        while (long < n && front[(i + long) % n]) long++;
        const above = Array.from({ length: long + 1 }, (_, k) => edge[(i + k) % n]!), below = above.map(([px, py]): Point => [px, py + drop]);
        sides.push([...above, ...below.toReversed()]);
        lines.push([above[0]!, ...below, above.at(-1)!]);
        if (!soft) continue;
        // On something thick, each bit of a round corner gets its own light, as far as one can tell the difference.
        const light = (k: number) => { const [nx, ny] = normals![(i + k) % n]!; return Math.round(eye.light(nx, ny) * 12) / 12; };
        for (let from = 0, to = 0; from < long; from = to) {
          while (to < long && light(to) === light(from)) to++;
          const tone = wall(color, light(from), side);
          this.paint([...above.slice(from, to + 1), ...below.slice(from, to + 1).toReversed()], tone, tone, 0.7);
        }
      }
      if (!soft) this.all(sides, wall(color, 0.45, side));
      if (stroke) this.all(lines, null, stroke, width, false);
    }
    this.paint(edge, top, stroke, width);
  }

  /** What a box or a can throws on the thing it stands on. */
  shade(x: number, y: number, z: number, size: number, h: number, round: boolean, color: string) {
    const { eye, c } = this, [sx, sy] = eye.shadow(), tx = x + sx * h, ty = y + sy * h, r = size / 2;
    const points: Point[] = [];
    if (round) {
      const from = Math.atan2(sy, sx) + Math.PI / 2;
      for (let i = 0; i <= 8; i++) { const a = from + i / 8 * Math.PI; points.push(eye.at(x + Math.cos(a) * r, y + Math.sin(a) * r, z)); }
      for (let i = 0; i <= 8; i++) { const a = from + Math.PI + i / 8 * Math.PI; points.push(eye.at(tx + Math.cos(a) * r, ty + Math.sin(a) * r, z)); }
      this.trace(points);
    } else {
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) points.push(eye.at(x + i * r, y + j * r, z), eye.at(tx + i * r, ty + j * r, z));
      this.trace(hull(points));
    }
    c.fillStyle = color;
    c.fill();
  }

  /** The shadow of something bigger, with any outline. */
  shadeOf(outline: Outline, x: number, y: number, z: number, h: number, color: string) {
    const [sx, sy] = this.eye.shadow();
    this.trace(hull(outline.flatMap(([px, py]) => [this.eye.at(x + px, y + py, z), this.eye.at(x + px + sx * h, y + py + sy * h, z)])));
    this.c.fillStyle = color;
    this.c.fill();
  }

  /** Draws in centimeters on something level. Lines have to be drawn after it, or they'd be as flat as the rest. */
  on([x, y, z]: Place, draw: (c: CanvasRenderingContext2D) => void) {
    const { c, eye, density } = this, [px, py] = eye.at(x, y, z), s = eye.scale;
    c.save();
    c.setTransform(density, 0, 0, density, 0, 0);
    c.transform(eye.cos * s, eye.sin * eye.flat * s, -eye.sin * s, eye.cos * eye.flat * s, px, py);
    draw(c);
    c.restore();
  }

  /** Draws in centimeters on a wall that goes along x, or along y. Up is negative, as everywhere on a screen. */
  against([x, y, z]: Place, along: "x" | "y", draw: (c: CanvasRenderingContext2D) => void) {
    const { c, eye, density } = this, [px, py] = eye.at(x, y, z), s = eye.scale;
    c.save();
    c.setTransform(density, 0, 0, density, 0, 0);
    if (along === "x") c.transform(eye.cos * s, eye.sin * eye.flat * s, 0, eye.steep * s, px, py);
    else c.transform(-eye.sin * s, eye.cos * eye.flat * s, 0, eye.steep * s, px, py);
    draw(c);
    c.restore();
  }

  /** Text that lies on something. It's never upside down, however the model is turned, and smaller where there's less room. */
  write(text: string, place: Place, size: number, { color = ink, align = "center" as CanvasTextAlign, weight = 600, room = Infinity } = {}) {
    if (size * this.eye.scale < 4.5) return;
    this.on(place, (c) => {
      if (this.eye.cos < 0) c.rotate(Math.PI);
      c.fillStyle = color;
      c.font = `${weight} ${size}px Host, sans-serif`;
      c.textAlign = align;
      c.textBaseline = "middle";
      const wide = room < Infinity ? c.measureText(text).width : 0;
      if (wide > room) c.font = `${weight} ${size * room / wide}px Host, sans-serif`;
      c.fillText(text, 0, 0);
    });
  }

  /** A line through space with round corners. Returns the points on the screen. */
  wire(places: Place[], { width = 1.4, color = ink, round = 7, dash = null as number[] | null } = {}): Point[] {
    const { c } = this, points = places.map(([x, y, z]) => this.eye.at(x, y, z));
    c.beginPath();
    c.moveTo(...points[0]!);
    for (let i = 1; i < points.length - 1; i++) {
      const [a, b, d] = [points[i - 1]!, points[i]!, points[i + 1]!];
      const r = Math.min(round, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, Math.hypot(d[0] - b[0], d[1] - b[1]) / 2);
      c.arcTo(...b, ...d, r);
    }
    c.lineTo(...points.at(-1)!);
    if (dash) c.setLineDash(dash);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
    if (dash) c.setLineDash([]);
    return points;
  }

  /** A string between two points, which a third one pulls to its side. */
  arc([from, by, to]: readonly [Point, Point, Point], width = 1.4, color = ink) {
    const { c } = this;
    c.beginPath();
    c.moveTo(...from);
    c.quadraticCurveTo(...by, ...to);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  dot([x, y]: Point, r: number, fill: string = ink, stroke: string | null = null, width = 2) {
    const { c } = this;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
  }
}

/** A point on the way along some others, from 0 to 1. */
export function along(points: Point[], t: number): Point {
  const parts = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i]![0], y - points[i]![1])), all = parts.reduce((a, b) => a + b, 0);
  let left = limit(t) * all;
  for (const [i, part] of parts.entries()) {
    if (left <= part && part > 0) {
      const [a, b] = [points[i]!, points[i + 1]!], f = left / part;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    left -= part;
  }
  return points.at(-1)!;
}
