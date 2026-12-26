// The three guards as gates on the way into the cluster, and the request that has to get past them.
import { sheet } from "./arrange.ts";
import { ink, paper, tint, trouble } from "./ink.ts";
import type { Model } from "./model.ts";
import type { Pen } from "./pen.ts";
import { limit, smooth } from "./space.ts";

const gates = [{ x: -17, name: "Limits" }, { x: 2, name: "Pod Security" }, { x: 21, name: "Kyverno" }] as const;
const start = -36, end = 35, gap = 7.6;
const post = 1.5, opening = 7.2, high = 15.6;
/** The request itself. With 64 GiB of memory, it's higher than any gate. */
const size = { w: 7, d: 10.6, small: 3.2, big: 19 };
const names: Record<string, string> = { root: "root", privileged: "privileged", disk: "disk", network: "network", latest: "latest" };

/** Where the request is, and what's on it. Speeds are in centimeters for a millisecond. */
export class Request {
  x = start;
  high = size.small;
  wishes: string[] = [];
  /** Which gate has said no. */
  stopped: number | null = null;
  passed = false;
  open = [0, 0, 0];
  #to = start;
  #may = 0;
  #last = 0;
  #calm: boolean;
  #there: (() => void) | null = null;

  constructor(calm: boolean) { this.#calm = calm; }

  /** Puts other wishes on it, and brings it back to where it starts. */
  pack(wishes: string[]) {
    this.wishes = wishes;
    this.x = this.#to = start;
    this.#may = 0;
    this.stopped = null;
    this.passed = false;
    this.#there?.();
    this.#there = null;
  }

  /** Goes as far as the first gate, and waits there. */
  ask() { this.#to = gates[0].x - gap; }

  /** Goes on to the gate that says no, or through all of them. */
  hear(no: number, wake: () => void): Promise<void> {
    this.#may = no < 0 ? 0 : no;
    this.#to = no < 0 ? this.x : no < gates.length ? gates[no]!.x - gap : end;
    wake();
    return new Promise((done) => {
      this.#there = () => { if (no >= 0 && no < gates.length) this.stopped = no; this.passed = no >= gates.length; done(); };
      // The answer shouldn't have to wait for a drawing that nobody sees.
      setTimeout(() => { if (this.#there) { this.x = this.#to; this.#arrive(); wake(); } }, 3000);
    });
  }

  #arrive() { const there = this.#there; this.#there = null; there?.(); }

  /** Moves everything a bit. Says whether there's more to come. */
  move(now: number): boolean {
    const passed = Math.min(50, now - this.#last), tall = this.wishes.includes("memory") ? size.big : size.small;
    this.#last = now;
    const near = (from: number, to: number, speed: number) => this.#calm ? to : Math.abs(to - from) < 0.02 ? to : from + (to - from) * (1 - Math.exp(-passed / speed));
    const before = `${this.x}${this.high}${this.open}`;
    this.high = near(this.high, tall, 90);
    this.x = this.#calm ? this.#to : Math.min(this.#to, this.x + passed * 0.034);
    // A gate opens when it lets somebody through, and closes behind them.
    this.open = this.open.map((o, i) => near(o, i < this.#may && Math.abs(this.x - gates[i]!.x) < gap + 3 ? 1 : 0, 80));
    if (this.x === this.#to) this.#arrive();
    return before !== `${this.x}${this.high}${this.open}` || this.#there !== null;
  }
}

export function draw(pen: Pen, model: Model, request: Request) {
  const { eye } = pen, z = model.level("kubernetes").z + sheet.thick, color = model.color("watch"), left = eye.sin < 0;
  const things: { near: number; draw: () => void }[] = [];
  const add = (x: number, y: number, draw: () => void) => things.push({ near: eye.near(x, y), draw });
  pen.see = model.now.gates;
  // The way that it takes
  pen.wire([[start + 5, 0, z], [end, 0, z]], { width: 1.2, dash: [5, 5] });
  for (const [i, { x, name }] of gates.entries()) {
    const no = request.stopped === i, paint = no ? trouble : color, bar = z + 4.6 + 8.4 * smooth(limit(request.open[i]!));
    add(x, -opening, () => pen.box(x, -opening, z, post, post, high, paint));
    add(x, opening, () => pen.box(x, opening, z, post, post, high, paint));
    add(x, 0, () => {
      pen.box(x, 0, bar, 0.7, opening * 2 - post, 1.3, no ? trouble : ink);
      pen.box(x, 0, z + high, post + 0.5, opening * 2 + post + 0.8, 3.6, paint);
      pen.against([x + (left ? -1 : 1) * (post + 0.5) / 2, 0, z + high + 1.8], "y", (c) => {
        if (!left) c.scale(-1, 1);
        c.fillStyle = no ? paper : ink;
        c.font = "600 2.5px Host, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(name, 0, 0.1);
      });
    });
  }
  add(request.x, 0, () => load(pen, request, z, model.color("you"), left));
  for (const { draw } of things.toSorted((a, b) => a.near - b.near)) draw();
  pen.see = 1;
}

function load(pen: Pen, { x, high, wishes, passed }: Request, z: number, color: string, left: boolean) {
  const { w, d } = size, side = x + (left ? -w / 2 : w / 2), word = (text: string, up: number, size: number) => pen.against([side, 0, up], "y", (c) => {
    if (!left) c.scale(-1, 1);
    c.fillStyle = ink;
    c.font = `600 ${size}px Host, sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 0, 0.1);
  });
  if (passed) {
    // It got through, and because it was only a dry run, that's all that's left of it.
    pen.c.setLineDash([4, 3]);
    pen.box(x, 0, z, w, d, high, null);
    pen.c.setLineDash([]);
    return;
  }
  pen.shade(x, 0, z, w, high, false, "rgba(12,13,16,.17)");
  pen.box(x, 0, z, w, d, high, color);
  word(high > size.small + 4 ? "64 GiB" : "request", z + high / 2, high > size.small + 4 ? 3 : 2);
  let up = z + high;
  for (const wish of wishes) {
    const name = names[wish];
    if (!name) continue;
    pen.box(x, 0, up, w - 0.8, d - 0.8, 2.35, tint(color, 0.72));
    word(name, up + 1.18, 1.8);
    up += 2.35;
  }
}
