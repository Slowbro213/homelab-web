// The two laptops, closed or taken apart.
import type { Machine } from "../live/protocol.ts";
import { darker, ink, lighter, mix, paper, trouble } from "./ink.ts";
import type { Pen } from "./pen.ts";
import { limit, rounded, smooth, type Place } from "./space.ts";

export const homes = { cachyos: { x: -21, w: 35.8, d: 23.6 }, tux: { x: 21, w: 33.5, d: 23 } } as const;
export type Home = keyof typeof homes;
export const isHome = (name: string): name is Home => name in homes;

/** What can be full or busy, and the color it's filled with. The page uses the same ones, see look/site.css. */
export const gauges = { cpu: "#ff960f", memory: "#2f6bff", disk: "#9559ff", battery: "#1fae5b" };

type Box = readonly [x: number, y: number, w: number, d: number];
type Shell = { outline: ReturnType<typeof rounded>; inside: ReturnType<typeof rounded>; body: string; keys: string; name: string; threads: [number, number]; chip: Box; fan: [number, number, number]; memory: Box; disk: Box; battery: Box; board: Box };

const shells: Record<Home, Shell> = {
  cachyos: {
    outline: rounded(35.8, 23.6, 1.6), inside: rounded(33.2, 21, 0.9), body: "#cfd5dd", keys: "#40454e", name: ink, threads: [4, 2],
    board: [0, -4.9, 31.4, 10.4], fan: [-11.9, -5, 3.5], chip: [-3.6, -5, 7.4, 7.4], memory: [4.9, -4.9, 6.6, 8.2], disk: [11.9, -5.9, 5.8, 6.2], battery: [0, 6, 27.5, 7.6],
  },
  tux: {
    outline: rounded(33.5, 23, 1.1), inside: rounded(31, 20.6, 0.7), body: "#4a505a", keys: "#17191d", name: paper, threads: [2, 2],
    board: [0, -4.6, 29.4, 10.4], fan: [10.9, -4.6, 3.4], chip: [2.6, -4.7, 7, 7], memory: [-4.9, -4.6, 5.8, 8], disk: [-11.3, -4.6, 5.4, 8], battery: [0, 6, 23, 7.4],
  },
};

/** How far the pieces are from each other when a laptop is open. */
const apart = { inside: 7.6, deck: 17, lid: 25.5 };

export function laptop(pen: Pen, name: Home, open: number, machine: Machine | undefined) {
  const { x } = homes[name], shell = shells[name], { outline, body } = shell, seen = pen.see, gap = smooth(open);
  const off = machine?.up === false, stroke = ink;
  pen.shadeOf(outline, x, 0, 0, 3, "rgba(12,13,16,.08)");
  if (off) {
    // Something that isn't there is only drawn with dashes.
    pen.c.setLineDash([4, 3]);
    pen.slab(outline, x, 0, 0, 2.2, paper, { top: paper });
    pen.c.setLineDash([]);
    pen.write(name, [x, 0, 2.2], 3.6);
    pen.write("is off", [x, 4.4, 2.2], 2.4, { weight: 500 });
    return;
  }
  pen.slab(outline, x, 0, 0, 1.1, body, { soft: true, stroke });
  if (gap > 0.004) {
    pen.shape(shell.inside.map(([px, py]): Place => [x + px, py, 1.1]), darker(body, 0.34), ink, 0.7);
    pen.see = seen * limit(gap * 5);
    inside(pen, shell, x, 1.1 + apart.inside * gap, machine);
    pen.see = seen * (1 - gap * 0.62);
    deck(pen, shell, name, x, 1.1 + apart.deck * gap);
  }
  // The lid lies on top of it all.
  pen.see = seen * (1 - gap * 0.66);
  const top = 1.1 + apart.lid * gap;
  pen.slab(outline, x, 0, top, 1.1, body, { soft: true, stroke });
  pen.see = seen;
  pen.write(name, [x, 0, top + 1.1], 3.8, { color: gap > 0.5 ? ink : shell.name });
  if (gap < 0.5) light(pen, [x + (name === "cachyos" ? 10.4 : 6.2), 0.15, top + 1.1], machine);
}

/** Shows whether it's on, if anybody knows. */
function light(pen: Pen, place: Place, machine: Machine | undefined) {
  const color = machine?.up == null ? null : machine.up ? "#35d073" : trouble;
  pen.on(place, (c) => { c.beginPath(); c.arc(0, 0, 0.75, 0, Math.PI * 2); if (color) { c.fillStyle = color; c.fill(); } c.lineWidth = 0.2; c.strokeStyle = color ? "rgba(12,13,16,.55)" : "rgba(128,132,140,.9)"; c.stroke(); });
}

function inside(pen: Pen, shell: Shell, x: number, z: number, m: Machine | undefined) {
  const { board, fan, chip, memory, disk, battery, threads } = shell;
  gauge(pen, x, z, battery, 0.8, m?.battery, gauges.battery);
  pen.box(x + board[0], board[1], z, board[2], board[3], 0.35, "#1b7a60", { top: "#1f8a6d" });
  const on = z + 0.35;
  // A few lines on the board, and the pipe that carries the heat to the fan
  pen.on([x + board[0], board[1], on], (c) => {
    c.strokeStyle = "rgba(255,255,255,.28)";
    c.lineWidth = 0.13;
    c.beginPath();
    for (let i = 0; i < 7; i++) { const y = -board[3] / 2 + 0.7 + i * 0.5; c.moveTo(-board[2] / 2 + 0.8, y); c.lineTo(-board[2] / 2 + 6 + i * 1.1, y); c.lineTo(-board[2] / 2 + 7.4 + i * 1.1, y + 1.4); }
    c.stroke();
    c.strokeStyle = "#d98a52";
    c.lineWidth = 0.95;
    c.beginPath(); c.moveTo(fan[0], fan[1] - board[1]); c.lineTo(chip[0], chip[1] - board[1]); c.stroke();
  });
  pen.can(x + fan[0], fan[1], on, fan[2], 0.8, "#3b4048");
  pen.on([x + fan[0], fan[1], on + 0.8], (c) => {
    c.strokeStyle = "rgba(255,255,255,.55)";
    c.lineWidth = 0.24;
    c.beginPath();
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; c.moveTo(Math.cos(a) * 1, Math.sin(a) * 1); c.lineTo(Math.cos(a + 0.5) * (fan[2] - 0.5), Math.sin(a + 0.5) * (fan[2] - 0.5)); }
    c.stroke();
  });
  // Every thread of the processor is a square that lights up when it has something to do.
  const [px, py, size] = chip, [cols, rows] = threads, all = cols * rows, busy = (m?.cpu ?? 0) / 100 * all, wide = (size - 1.2) / cols, deep = (size - 1.2) / rows;
  pen.box(x + px, py, on, size, size, 0.7, "#e4e7eb", { top: "#f3f4f6" });
  for (let i = 0; i < all; i++) {
    const lit = limit(busy - i);
    const cx = x + px - (size - 1.2) / 2 + wide * (i % cols + 0.5), cy = py - (size - 1.2) / 2 + deep * (Math.floor(i / cols) + 0.5);
    pen.box(cx, cy, on + 0.7, wide * 0.8, deep * 0.8, 0, null, { top: m?.cpu == null ? null : mix(gauges.cpu, paper, 0.08 + 0.92 * lit), width: 0.7 });
  }
  gauge(pen, x, on, memory, 0.7, m?.memory, gauges.memory);
  gauge(pen, x, on, disk, 0.55, m?.disk, gauges.disk);
}

/** Something that can be full, with how full it is on it. */
function gauge(pen: Pen, x: number, z: number, [px, py, w, d]: Box, h: number, percent: number | null | undefined, color: string) {
  pen.box(x + px, py, z, w, d, h, "#dfe3e8", { top: "#f3f4f6" });
  const iw = w - 0.9, id = d - 0.9, long = iw >= id;
  if (percent == null) {
    pen.c.setLineDash([3, 2.5]);
    pen.box(x + px, py, z + h, iw, id, 0, null, { width: 0.7 });
    pen.c.setLineDash([]);
  } else {
    const part = limit(percent / 100);
    pen.box(x + px, py, z + h, iw, id, 0, null, { top: paper, width: 0.6 });
    // It fills up from the left, or from the front.
    if (long) pen.box(x + px - iw / 2 * (1 - part), py, z + h, iw * part, id, 0, null, { top: color, stroke: null });
    else pen.box(x + px, py + id / 2 * (1 - part), z + h, iw, id * part, 0, null, { top: color, stroke: null });
  }
  pen.write(percent == null ? "?" : `${Math.round(percent)}%`, [x + px, py, z + h], Math.min(long ? 4.2 : 2.7, id * 0.62), { weight: 700, room: iw * 0.88 });
}

function deck(pen: Pen, { outline, body, keys }: Shell, name: Home, x: number, z: number) {
  const { w, d } = homes[name], rows = 5, cols = 14, kw = w * 0.89 / cols, kd = d * 0.5 / rows;
  pen.slab(outline, x, 0, z, 0.5, body, { soft: true });
  pen.on([x, 0, z + 0.5], (c) => {
    c.fillStyle = keys;
    c.beginPath();
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const space = r === rows - 1 && k > 3 && k < 10;
      if (space && k > 4) continue;
      c.rect(-w * 0.445 + kw * k + 0.2, -d * 0.41 + kd * r + 0.2, kw * (space ? 6 : 1) - 0.4, kd - 0.4);
    }
    c.fill();
    c.strokeStyle = lighter(keys, 0.2);
    c.lineWidth = 0.18;
    c.strokeRect(-w * 0.15, d * 0.17, w * 0.3, d * 0.27);
  });
}
