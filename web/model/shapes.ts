// What each sheet is cut into, so that one can see what it's for: a drawer for what's kept, an eye for who keeps watch.
import { ink, lighter, mix, paper, tint } from "./ink.ts";
import { homes } from "./laptops.ts";
import { print, type Logo } from "./logos.ts";
import type { Pen } from "./pen.ts";
import { corners, rounded, type Outline, type Place, type Point } from "./space.ts";

export const thick = 0.6;
export type Look = { name: string; color: string };
/** Draws what's under the blocks, and what's in front of them. */
export type Shape = { under: (pen: Pen, look: Look, z: number, more: More) => void; over?: (pen: Pen, look: Look, z: number, more: More) => void };
/** What some of them need as well: the logos, how much room there is below the next sheet, where the eye looks (from -1 to 1), and what's in the address bar. */
export type More = { logos: Map<string, Logo>; room: number; gaze: Point; address: string };

/** The part of a convex shape that lies between two slanted lines, which is where light falls on it. */
const shines = new WeakMap<Outline, Outline[]>();
function shine(outline: Outline): Outline[] {
  const known = shines.get(outline);
  if (known) return known;
  const xs = outline.map(([x]) => x), left = Math.min(...xs), wide = Math.max(...xs) - left, lean = 0.55;
  const cut = (points: Point[], limit: number, way: 1 | -1) => points.flatMap((a, i): Point[] => {
    const b = points[(i + 1) % points.length]!, far = ([x, y]: Point) => (x + y * lean - limit) * way, [p, q] = [far(a), far(b)];
    return [...(p >= 0 ? [a] : []), ...(p >= 0 !== q >= 0 ? [[a[0] + (b[0] - a[0]) * p / (p - q), a[1] + (b[1] - a[1]) * p / (p - q)] as Point] : [])];
  });
  const list = [[0.17, 0.27], [0.3, 0.325]].map(([from, to]) => cut(cut([...outline], left + wide * from!, 1), left + wide * to!, -1));
  shines.set(outline, list);
  return list;
}

/** A sheet of colored acrylic, with two streaks of light from its back edge to the front. If it has dents, the light only falls on `flat`. */
export function acrylic(pen: Pen, outline: Outline, [x, y, z]: Place, color: string, { high = thick, flat = outline } = {}) {
  pen.slab(outline, x, y, z, high, color, { top: lighter(color, 0.26, 0.74), side: 0.9 });
  pen.all(shine(flat).map((one) => one.map(([px, py]) => pen.eye.at(x + px, y + py, z + high))), "rgba(255,255,255,.2)");
}

/** A small plate with a name on it, for what has no room for one. */
function plate(pen: Pen, name: string, [x, y, z]: Place, w: number, color: string, size = 3.1) {
  acrylic(pen, sized(w, size * 1.72), [x, y, z], color);
  pen.write(name, [x, y, z + thick], size);
}
const plates = new Map<string, Outline>();
function sized(w: number, d: number): Outline {
  const key = `${w} ${d}`;
  return plates.get(key) ?? plates.set(key, rounded(w, d, 1.1, 3)).get(key)!;
}

// ---- NixOS ----

/** One of the six arms of its logo, around the middle, for a logo that's 24 wide. */
const arm: Point[] = [[-2.43, -6.55], [0.76, -6.54], [2.11, -4.21], [-9.58, -4.21], [-8.26, -6.55], [-5.12, -6.54], [-6.68, -9.25], [-6.01, -10.41], [-4.65, -10.41]];
const flake = Array.from({ length: 6 }, (_, i): Outline => arm.map(([x, y]): Point => { const a = i * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), k = 1.24; return [(x * c - y * s) * k, (x * s + y * c) * k]; }));

/** NixOS is on each laptop by itself. Below it are the versions from before, of which nothing is thrown away. */
export function system(pen: Pen, { name, color }: Look, z: number, before: number) {
  for (const { x } of [homes.tux, homes.cachyos]) {
    const seen = pen.see;
    for (let i = 3; i > 0 && before > 0.01; i--) {
      pen.see = seen * before * (0.5 - i * 0.1);
      for (const one of flake) pen.shape(one.map(([px, py]): Place => [x + px, py, z - i * 1.9 * before]), mix(color, paper, 0.3, 0.5), ink, 0.8);
    }
    pen.see = seen;
    for (const [i, one] of flake.entries()) pen.slab(one, x, 0, z, thick, i % 2 ? color : tint(color, 0.34), { top: lighter(i % 2 ? color : tint(color, 0.34), 0.1, 0.9), side: 0.95 });
    plate(pen, name, [x, 15.6, z], 13, color);
  }
}

// ---- Kubernetes: the word is Greek for whoever steers a ship, so this is one, and the pods are its cargo ----

const bow = 22, tip = 50, beam = 15, stern = -44;
const side = Array.from({ length: 13 }, (_, i): Point => { const t = i / 12, x = bow + (tip - bow) * Math.sin(t * Math.PI / 2); return [x, beam * (1 - ((x - bow) / (tip - bow)) ** 2.1)]; });
const hull: Outline = [...side.toReversed(), ...corners([[bow, beam], [stern, beam], [stern, -beam], [bow, -beam]], 4).filter(([x]) => x < 0), ...side.map(([x, y]): Point => [x, -y])];
const keel: Outline = hull.map(([x, y]): Point => [x * 0.955, y * 0.86]);

/** Where the captain would be. */
function bridge(pen: Pen, z: number, color: string, room: number) {
  const { eye } = pen, x = -40.6, w = 3.8, d = 17, h = Math.min(4.4, room - 1.8), i = eye.sin > 0 ? 1 : -1;
  if (h < 1) return;
  pen.shade(x, 0, z, w, h, false, "rgba(12,13,16,.12)");
  pen.box(x, 0, z, w, d, h, tint(color, 0.7));
  pen.against([x + i * w / 2, 0, z], "y", (c) => {
    c.beginPath();
    for (let k = -3; k <= 3; k++) c.roundRect(k * 2.25 - 0.8, 0.9 - h, 1.6, 1.5, 0.25);
    c.fillStyle = ink; c.fill();
  });
  pen.box(x, 0, z + h, w * 0.7, d * 0.42, 1.7, tint(color, 0.7));
}

const ship: Shape = {
  under(pen, { name, color }, z, { logos, room }) {
    pen.slab(keel, 0, 0, z - 2.2, 2.2, color, { top: null, side: 0.9 });
    acrylic(pen, hull, [0, 0, z], color);
    pen.on([0, 0, z + thick], (c) => {
      // The rail
      c.beginPath();
      for (const [x, y] of hull) c.lineTo(x * 0.972, y * 0.93);
      c.closePath(); c.lineWidth = 0.18; c.strokeStyle = "rgba(12,13,16,.45)"; c.stroke();
    });
    if (pen.eye.sin >= 0) bridge(pen, z + thick, color, room);
    const wheel = logos.get("kubernetes");
    if (wheel) print(pen, wheel, pen.eye.at(39.6, 0, z + thick), 8.6 / 24 * pen.eye.scale);
    pen.write(name, [-6, 11.6, z + thick], 3.1);
  },
  // From here, it stands in front of the cargo.
  over(pen, { color }, z, { room }) { if (pen.eye.sin < 0) bridge(pen, z + thick, color, room); },
};

// ---- a drawer, for what's kept ----

const tray = { w: 84, d: 29, high: 3 }, floor = rounded(tray.w, tray.d, 0.8, 2);
/** Between the compartments: from one point to another one. */
const boards: [Point, Point][] = [[[-14.6, -14.5], [-14.6, 14.5]], [[5.6, -14.5], [5.6, 14.5]], [[17.9, -14.5], [17.9, 14.5]], [[29.6, -14.5], [29.6, 14.5]], [[5.6, -0.6], [42, -0.6]]];

const drawer: Shape = {
  under(pen, { color }, z, { room }) {
    const { eye } = pen, up = z + thick, high = Math.min(tray.high, room - thick), a = tray.w / 2, b = tray.d / 2, j = eye.cos > 0 ? -1 : 1, i = eye.sin > 0 ? -1 : 1, pane = mix(color, paper, 0.62, 0.66);
    acrylic(pen, floor, [0, 0, z], color);
    for (const [from, to] of boards) pen.shape([[...from, up], [...to, up], [...to, up + 1.1], [...from, up + 1.1]], mix(color, paper, 0.72, 0.8), ink, 0.7);
    if (high < 0.1) return;
    pen.shape([[-a, j * b, up], [a, j * b, up], [a, j * b, up + high], [-a, j * b, up + high]], pane, ink, 1);
    pen.shape([[i * a, -b, up], [i * a, b, up], [i * a, b, up + high], [i * a, -b, up + high]], pane, ink, 1);
  },
  over(pen, { name, color }, z, { room }) {
    const { eye } = pen, up = z + thick, high = Math.min(tray.high, room - thick), a = tray.w / 2, b = tray.d / 2, j = eye.cos > 0 ? 1 : -1, i = eye.sin > 0 ? 1 : -1;
    if (high < 0.1) return;
    pen.shape([[i * a, -b, up], [i * a, b, up], [i * a, b, up + high], [i * a, -b, up + high]], mix(color, paper, 0.6, 0.4), ink, 1);
    // The front is a bit bigger than the rest. It has a label, and two knobs to pull it out.
    pen.against([0, j * (b + 0.4), z], "x", (c) => {
      c.scale(j, high / tray.high);
      c.beginPath(); c.roundRect(-a - 1.2, -4.6, 2 * a + 2.4, 6.6, 0.7); c.fillStyle = mix(color, paper, 0.86, 0.62); c.fill();
      c.lineWidth = 0.11 * 10 / eye.scale; c.strokeStyle = ink; c.stroke();
      c.beginPath(); c.roundRect(-17.4, -3.2, 34.8, 4.2, 0.5); c.fillStyle = paper; c.fill(); c.stroke();
      for (const x of [-28, 28]) { c.beginPath(); c.arc(x, -1.1, 1.35, 0, Math.PI * 2); c.fillStyle = tint(color, 0.5); c.fill(); c.stroke(); }
      if (eye.scale < 1.6) return;
      c.fillStyle = ink; c.font = "600 2.9px Host, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(name, 0, -1);
    });
  },
};

// ---- an eye, for who keeps watch ----

/** Two arcs that meet at the sides. */
function lens(w: number, d: number, steps = 26): Outline {
  const r = (w * w + d * d) / (2 * d), arc = (n: number): Point => { const x = w * Math.cos(n / steps * Math.PI); return [x, Math.max(0, Math.sqrt(r * r - x * x) + d - r)]; };
  return [...Array.from({ length: steps }, (_, i) => arc(i)), ...Array.from({ length: steps }, (_, i): Point => { const [x, y] = arc(i); return [-x, -y]; })];
}
const lid = lens(51, 21), white = lens(45.6, 17.4), lashes = [-0.68, -0.44, -0.2, 0.04, 0.28, 0.52].map((t): [Point, Point] => { const x = t * 51, r = (51 ** 2 + 21 ** 2) / 42, y = -(Math.sqrt(r * r - x * x) + 21 - r); return [[x, y], [x + x * 0.055, y - 4.4 + Math.abs(t) * 1.6]]; });

const eye: Shape = {
  under(pen, { name, color }, z, { gaze }) {
    const up = z + thick, x = gaze[0] * 3.2, y = -2 + gaze[1] * 2;
    pen.all(lashes.map(([from, to]) => [pen.eye.at(...from, up), pen.eye.at(...to, up)]), null, ink, Math.max(1.6, 0.36 * pen.eye.scale), false);
    acrylic(pen, lid, [0, 0, z], color);
    pen.shape(white.map(([px, py]): Place => [px, py, up]), lighter(color, 0.84, 0.86), ink, 0.8);
    pen.can(x, y, up, 11, 0.7, color, { top: color });
    pen.on([x, y, up + 0.7], (c) => {
      c.strokeStyle = "rgba(12,13,16,.34)"; c.lineWidth = 0.22; c.beginPath();
      for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, r = i % 2 ? 9.6 : 8.4; c.moveTo(Math.cos(a) * 6.4, Math.sin(a) * 6.4); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      c.stroke();
    });
    pen.can(x, y, up + 0.7, 5.3, 0.6, "#23262d", { top: "#14161a" });
    const [px, py] = pen.eye.at(x, y, up + 1.3), s = pen.eye.scale;
    pen.c.beginPath(); pen.c.ellipse(px - 1.9 * s, py - 1.1 * s, 1.35 * s, 0.85 * s, -0.4, 0, Math.PI * 2); pen.c.fillStyle = paper; pen.c.fill();
    pen.write(name, [0, 14.6, up], 3);
  },
};

// ---- wheels that turn each other, for who runs the place ----

export const wheels = [{ x: -30, y: 3 }, { x: 0, y: -3 }, { x: 30, y: 3 }] as const;
const teeth = 14, pitch = Math.hypot(30, 6) / 2;
/** A wheel with teeth, of which one points in this direction. */
function gear(turned: number): Outline {
  const one = Math.PI * 2 / teeth, points: Point[] = [];
  for (let i = 0; i < teeth; i++) for (const [at, r] of [[-0.5, -1.75], [-0.3, -1.75], [-0.17, 1.75], [0.17, 1.75], [0.3, -1.75]] as const) {
    const a = turned + (i + at) * one, long = pitch + r;
    points.push([Math.cos(a) * long, Math.sin(a) * long]);
  }
  return points;
}
const slope = Math.atan2(-6, 30), tooth = Math.PI * 2 / teeth;
// Where one of them has a tooth, the next one has a gap.
const second = slope + Math.PI + tooth / 2, third = 2 * (Math.PI - slope) - second + tooth / 2;
const gears = [gear(slope), gear(second), gear(third)], hub = rounded(23.4, 23.4, 11.69, 10), tongue = rounded(33, 13, 1.2, 3);

const machine: Shape = {
  under(pen, { name, color }, z) {
    acrylic(pen, tongue, [0, 14, z], color, { high: 0.7 });
    pen.write(name, [0, 17.7, z + 0.7], 3.1);
    for (const i of [1, 2, 0]) {
      const { x, y } = wheels[i]!, own = i === 1 ? tint(color, 0.24) : color;
      acrylic(pen, gears[i]!, [x, y, z], own, { high: 1.1, flat: hub });
      pen.shape(hub.map(([px, py]): Place => [x + px, y + py, z + 1.1]), lighter(own, 0.5, 0.6), ink, 0.7);
    }
  },
};

// ---- a browser window, for what people visit ----

const frame = { w: 80, d: 33, bar: 5.4 }, pane = rounded(frame.w, frame.d, 1.8);

const browser: Shape = {
  under(pen, { name, color }, z, { address }) {
    const a = frame.w / 2, b = frame.d / 2, up = z + thick;
    acrylic(pen, pane, [0, 0, z], color);
    pen.on([0, 0, up], (c) => {
      const thin = 0.9 / pen.eye.scale;
      c.beginPath(); c.roundRect(-a, -b, frame.w, frame.bar, [1.8, 1.8, 0, 0]); c.fillStyle = mix(color, paper, 0.9, 0.85); c.fill();
      c.strokeStyle = ink; c.lineWidth = thin; c.beginPath(); c.moveTo(-a, -b + frame.bar); c.lineTo(a, -b + frame.bar); c.stroke();
      c.fillStyle = paper;
      for (const x of [-37, -33.6, -30.2]) { c.beginPath(); c.arc(x, -b + frame.bar / 2, 1.05, 0, Math.PI * 2); c.fill(); c.stroke(); }
      c.beginPath(); c.roundRect(-26, -b + 0.95, 63.4, frame.bar - 1.9, 1.75); c.fill(); c.stroke();
    });
    pen.write(address, [-23.8, -b + frame.bar / 2, up], 2.1, { align: pen.eye.cos < 0 ? "right" : "left", weight: 500 });
    pen.write(name, [0, 13.9, up], 3.1);
  },
};

// ---- a ticket, for what's only here for whoever visits ----

/** A rectangle that something round has bitten into: at both ends of the lines along which it's torn, and all along its sides. */
function bitten(w: number, d: number, tears: number[]): Outline {
  const a = w / 2, b = d / 2, list: Point[] = [], bite = (x: number, y: number, r: number, from: number) => { for (let i = 0; i <= 8; i++) { const t = from - i / 8 * Math.PI; list.push([x + Math.cos(t) * r, y + Math.sin(t) * r]); } };
  const small = [-3, -1, 1, 3].map((n) => n * d / 8);
  for (const y of small) bite(a, y, 1.25, -Math.PI / 2);
  list.push([a, b]);
  for (const x of tears.toSorted((p, q) => q - p)) bite(x, b, 2, 0);
  list.push([-a, b]);
  for (const y of small.toReversed()) bite(-a, y, 1.25, Math.PI / 2);
  list.push([-a, -b]);
  for (const x of tears) bite(x, -b, 2, Math.PI);
  list.push([a, -b]);
  return list;
}
const tears = [-20.6, 20.6], stub = bitten(86, 28, tears), middle = rounded(80, 24, 0.01, 1);

const ticket: Shape = {
  under(pen, { name, color }, z) {
    acrylic(pen, stub, [0, 0, z], color, { flat: middle });
    pen.c.setLineDash([1.2 * pen.eye.scale / 2, 1.6 * pen.eye.scale / 2]);
    pen.all(tears.map((x) => [pen.eye.at(x, -11.8, z + thick), pen.eye.at(x, 11.8, z + thick)]), null, ink, 1.1, false);
    pen.c.setLineDash([]);
    pen.write(name, [0, 11.5, z + thick], 3.1);
  },
};

// ---- a doormat, for the way in ----

const mat = { w: 78, d: 28 }, rug = rounded(mat.w, mat.d, 0.7, 2);

const doormat: Shape = {
  under(pen, { name, color }, z) {
    const a = mat.w / 2, b = mat.d / 2, up = z + thick, threads = 14, s = pen.eye.scale;
    const fringe = [-1, 1].flatMap((side) => Array.from({ length: threads }, (_, i) => {
      const y = (i + 0.5 - threads / 2) * (mat.d - 1) / threads;
      return [pen.eye.at(side * (a - 1), y, z + 0.3), pen.eye.at(side * (a + 2.3), y, z + 0.3)];
    }));
    pen.all(fringe, null, ink, 0.62 * s + 1.8, false);
    pen.all(fringe, null, tint(color, 0.45), 0.62 * s, false);
    acrylic(pen, rug, [0, 0, z], color);
    pen.on([0, 0, up], (c) => {
      c.strokeStyle = ink; c.lineWidth = 0.2; c.strokeRect(-a + 1.5, -b + 1.5, mat.w - 3, mat.d - 3);
      c.strokeStyle = "rgba(12,13,16,.1)"; c.lineWidth = 0.32; c.beginPath();
      for (let x = -a + 3; x < a - 2; x += 1.7) { c.moveTo(x, -b + 1.6); c.lineTo(x, b - 1.6); }
      c.stroke();
    });
    pen.write(name, [13, 10.4, up], 3.1);
  },
};

export const shapes: Record<string, Shape> = { kubernetes: ship, keep: drawer, watch: eye, run: machine, visit: browser, you: ticket, in: doormat };
