// Where things are in the model, and where that is on the screen. One unit is a centimeter:
// x goes along the laptops, y comes toward whoever looks at them, and z goes up.

export type Point = [x: number, y: number];
export type Place = [x: number, y: number, z: number];
/** The edge of something flat, seen from above. */
export type Outline = readonly Point[];

/** How the model is looked at: what's in the middle, from which side, and how many centimeters have to fit on the screen. */
export type View = { look: Place; yaw: number; pitch: number; wide: number; high: number };

export class Camera {
  /** Pixels for a centimeter. */
  scale = 1;
  cos = 1;
  sin = 0;
  /** How much is left of a centimeter that points at the viewer, and of one that points up. */
  flat = 0.5;
  steep = 0.85;
  #x = 0;
  #y = 0;
  #look: Place = [0, 0, 0];

  /** Looks at the model, in a part of the screen. */
  point({ look, yaw, pitch, wide, high }: View, left: number, top: number, width: number, height: number) {
    this.cos = Math.cos(yaw);
    this.sin = Math.sin(yaw);
    this.flat = Math.sin(pitch);
    this.steep = Math.cos(pitch);
    this.scale = Math.min(width / wide, height / high);
    this.#x = left + width / 2;
    this.#y = top + height / 2;
    this.#look = look;
  }

  at(x: number, y: number, z: number): Point {
    const dx = x - this.#look[0], dy = y - this.#look[1], s = this.scale;
    return [
      this.#x + (dx * this.cos - dy * this.sin) * s,
      this.#y + ((dx * this.sin + dy * this.cos) * this.flat - (z - this.#look[2]) * this.steep) * s,
    ];
  }

  /** How near something is to the viewer. Whatever is nearer has to be drawn later. */
  near(x: number, y: number): number {
    return x * this.sin + y * this.cos;
  }

  /** How much light falls on a wall that faces this way, from 0 to 1. The light comes from the left, however the model is turned. */
  light(x: number, y: number): number {
    return 0.5 + 0.5 * (-0.92 * (x * this.cos - y * this.sin) + 0.3 * (x * this.sin + y * this.cos));
  }

  /** Where the shadow of something ends that is a centimeter high. */
  shadow(): Point {
    const right = 0.4, back = -0.06;
    return [right * this.cos + back * this.sin, -right * this.sin + back * this.cos];
  }
}

/** A rectangle with round corners around the origin. Its walls face outward, see `walls`. */
export function rounded(w: number, d: number, r: number, steps = 5): Outline {
  const list: Point[] = [];
  for (const [cx, cy, from] of [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]] as const) {
    for (let i = 0; i <= steps; i++) {
      const a = (from + i / steps) * Math.PI / 2;
      list.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  }
  return list;
}

/** Any shape with round corners. Its corners have to go around it the same way as those of `rounded`. */
export function corners(points: readonly Point[], r: number, steps = 6): Outline {
  return points.flatMap((v, i): Point[] => {
    const toward = ([x, y]: Point): Point => { const dx = x - v[0], dy = y - v[1], part = r / Math.hypot(dx, dy); return [v[0] + dx * part, v[1] + dy * part]; };
    const a = toward(points.at(i - 1)!), b = toward(points[(i + 1) % points.length]!);
    return Array.from({ length: steps + 1 }, (_, k) => { const t = k / steps, u = 1 - t; return [u * u * a[0] + 2 * u * t * v[0] + t * t * b[0], u * u * a[1] + 2 * u * t * v[1] + t * t * b[1]]; });
  });
}

/** A cloud: the edge of a few circles that overlap, flat in front, seen from a point inside. */
export function bubbles(circles: readonly (readonly [x: number, y: number, r: number])[], from: Point, steps = 144): Outline {
  const last = circles.at(-1)!, first = circles[0]!, front = Math.min(first[1] + first[2], last[1] + last[2]);
  const list: Point[] = [];
  for (let i = 0; i < steps; i++) {
    const a = i / steps * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
    let far = 0;
    for (const [cx, cy, r] of circles) {
      const px = cx - from[0], py = cy - from[1], along = px * x + py * y, off = r * r - (px * px + py * py - along * along);
      if (off >= 0) far = Math.max(far, along + Math.sqrt(off));
    }
    // Between the first circle and the last one, it goes as far as the front.
    if (y > 0) {
      const long = (front - from[1]) / y, there = from[0] + x * long;
      if (there > first[0] && there < last[0]) far = long;
    }
    list.push([from[0] + x * far, from[1] + y * far]);
  }
  return list;
}

/** For every edge of an outline, the direction its wall faces. */
export function walls(outline: Outline): Point[] {
  return outline.map(([x, y], i) => {
    const [nx, ny] = outline[(i + 1) % outline.length]!, dx = nx - x, dy = ny - y, long = Math.hypot(dx, dy) || 1;
    return [dy / long, -dx / long];
  });
}

/** The smallest shape without dents that has all these points in it. */
export function hull(points: Point[]): Point[] {
  const sorted = points.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point[]) => {
    const edge: Point[] = [];
    for (const p of list) {
      while (edge.length > 1) {
        const [a, b] = [edge.at(-2)!, edge.at(-1)!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        edge.pop();
      }
      edge.push(p);
    }
    return edge.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

export const between = (a: number, b: number, t: number) => a + (b - a) * t;
export const limit = (n: number, low = 0, high = 1) => Math.max(low, Math.min(high, n));
export const smooth = (t: number) => t * t * (3 - 2 * t);
