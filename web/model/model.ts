// The model as a whole: everything in it, in the order in which it has to be drawn.
import type { Machine } from "../live/protocol.ts";
import { sheet, type Block } from "./arrange.ts";
import * as glovebox from "./glovebox.ts";
import { ink, paper, trouble } from "./ink.ts";
import { homes, laptop, type Home } from "./laptops.ts";
import * as outside from "./outside.ts";
import { along, Pen } from "./pen.ts";
import { scenes, type Level, type LineName, type Scene } from "./scenes.ts";
import { blocks, film, moving, plain, system, type Crew, type Growth, type Sheet, type Spot } from "./sheets.ts";
import { between, limit, type Place, type Point } from "./space.ts";

/** Something on its way: a question from a visitor, something that a visitor wishes for, or a change of mine. */
export type Dot = { path: string[]; from: number; lasts: number; kind: keyof typeof dots; back: boolean; lost?: boolean };
/** Two parts, of which the first may talk to the second. */
export type Rule = { from: string; to: string };
export type Label = { at: string; text: string; strong?: boolean };

const nothing: Level = { z: 0, see: 0, sorted: 0 };
/** So much at the bottom of the canvas belongs to the line about how the homelab is. */
const foot = 34;
const dots = { question: [4.6, paper], wish: [5.6, ""], change: [5, ink] } as const;

export class Model {
  pen: Pen;
  width = 0;
  height = 0;
  /** How many pixels at the left are only there for what's too big, see stage.css. */
  soft = 0;
  /** How many pixels at the top of the canvas are out of sight. */
  cut = 0;
  /** How far the visitor has turned it. */
  turned = 0;
  now: Scene = scenes.closed!;
  colors: Record<string, string>;
  layers: Sheet[] = [];
  machines: Partial<Record<Home, Machine>> = {};
  grown = new Map<string, Growth>();
  /** The part that somebody has chosen, with the rules about it, and the only ones that matter right now. */
  chosen = "";
  rules: Rule[] = [];
  focus: Set<string> | null = null;
  dots: Dot[] = [];
  labels: Label[] = [];
  spots: Spot[] = [];
  /** Which of the PC's orders matters right now. */
  order = "";
  /** Draws what only one chapter needs, on top of everything. */
  extra: ((pen: Pen, model: Model) => void) | null = null;
  #canvas: HTMLCanvasElement;
  #places = new Map<string, Place>();

  constructor(canvas: HTMLCanvasElement, colors: Record<string, string>) {
    this.#canvas = canvas;
    this.pen = new Pen(canvas.getContext("2d")!);
    this.colors = colors;
  }

  resize() {
    const { pen } = this;
    this.width = this.#canvas.clientWidth;
    this.height = this.#canvas.clientHeight;
    this.soft = Math.max(0, -parseFloat(getComputedStyle(this.#canvas).marginLeft) || 0);
    pen.density = Math.min(devicePixelRatio || 1, 2.5);
    this.#canvas.width = Math.round(this.width * pen.density);
    this.#canvas.height = Math.round(this.height * pen.density);
  }

  level(id: string): Level { return this.now.at[id] ?? nothing; }
  color(id: string): string { return this.colors[id] ?? "#9aa0aa"; }
  #faded = (part: string) => this.chosen === "" ? this.focus !== null && !this.focus.has(part)
    : this.chosen !== part && !this.rules.some((r) => r.from === part || r.to === part);

  /** Where something is in space, if it can be seen. */
  place(key: string): Place | null { return this.#places.get(key) ?? null; }
  spot(key: string): Point | null { const place = this.place(key); return place && this.pen.eye.at(...place); }
  /** The highest block of a part. */
  highest(part: string, like = ""): Block | null { return this.#blocks(part).find((b) => b.there && b.key.startsWith(like)) ?? null; }
  #blocks(part: string): Block[] { return this.layers.flatMap((l) => l.blocks).filter((b) => b.part === part).toSorted((a, b) => b.own.h - a.own.h); }

  draw(time: number) {
    const { pen, now, cut } = this, { eye } = pen;
    pen.begin(this.width, this.height);
    eye.point({ ...now.view, yaw: now.view.yaw + this.turned }, this.soft + 10, cut + 6, this.width - this.soft - 20, this.height - cut - 6 - foot);
    this.spots = [];
    this.#places.clear();

    this.#seen("tailnet", () => outside.tailscale(pen, this.spots));
    // What stands in front of the sheets or behind them, whichever way the model is turned
    const beside = () => {
      this.#seen("pc", (z) => outside.workstation(pen, z, this.spots));
      for (const [key, place] of [["pc", [outside.pc.x, outside.pc.y, outside.pc.h]], ["phone", [outside.phone.x, outside.phone.y, 1]], ["tailnet", [-24.5, 17.4, 0]]] as [string, Place][]) if (this.level(key).see > 0.5) this.#places.set(key, place);
    };
    const behind = eye.cos < 0, phone = () => this.#seen("phone", (z) => outside.mobile(pen, z, this.spots));
    if (behind) beside();
    if (eye.sin < 0) phone();
    for (const home of (["cachyos", "tux"] as const).toSorted((a, b) => eye.near(homes[a].x, 0) - eye.near(homes[b].x, 0))) {
      this.#seen(home, () => laptop(pen, home, now.open[home], this.machines[home]));
      this.spots.push({ key: home, part: home, ...this.#round([homes[home].x, 0, 2.2], 13) });
      this.#places.set(home, [homes[home].x, 0, 2.2]);
    }
    if (eye.sin >= 0) phone();
    const ground = this.level("kubernetes"), order = this.layers.map((l) => ({ layer: l, level: now.at[l.id] ?? { z: ground.z, see: 0, sorted: 0 } }));
    const steps: { z: number; draw: () => void }[] = [
      { z: this.level("nixos").z, draw: () => this.#seen("nixos", (z) => system(pen, { name: "NixOS", color: this.color("nixos") }, z, now.before)) },
      { z: ground.z, draw: () => {
        this.#seen("kubernetes", (z) => {
          plain(pen, { name: "Kubernetes", color: this.color("kubernetes") }, z);
          const town = order.filter((o) => o.level.sorted < 0.004).flatMap(({ layer }) => this.#crew(layer, 0, 1));
          if (!town.length || now.town < 0.01) return;
          this.#settle(town, z + sheet.thick, now.town);
          blocks(pen, { blocks: town.map((b) => ({ ...b, h: b.h * now.town, see: b.see * limit(now.town * 2) })), z: z + sheet.thick }, this.grown, this.#faded, ground.see > 0.6 ? this.spots : null);
        });
      } },
      ...order.filter((o) => o.level.sorted >= 0.004).map(({ layer, level }) => ({ z: level.z, draw: () => this.#layer(layer, level, ground.see * now.town) })),
      { z: this.level("cloud").z, draw: () => this.#seen("cloud", (z) => {
        this.#tunnel(z);
        outside.cloudflare(pen, z, this.color("cloud"), this.chosen.replace("cloud-", ""), this.focus !== null && !this.focus.has("cloud"), this.spots);
        for (const id of Object.keys(outside.services)) this.#places.set(`cloud-${id}`, outside.top(id, z));
      }) },
    ];
    for (const { draw } of steps.toSorted((a, b) => a.z - b.z)) draw();
    if (!behind) beside();
    this.#lines(time);
    this.extra?.(pen, this);
    pen.see = 1;
    for (const { at, text, strong } of this.labels) { const spot = this.spot(at); if (spot) this.tag(spot, text, strong); }
  }

  #seen(id: string, draw: (z: number) => void) {
    const { z, see } = this.level(id);
    if (see < 0.01) return;
    this.pen.see = see;
    draw(z);
    this.pen.see = 1;
  }

  #round(place: Place, r: number) { const [x, y] = this.pen.eye.at(...place); return { x, y, r: r * this.pen.eye.scale }; }

  #crew(layer: Sheet, sorted: number, see: number): Crew["blocks"] {
    return layer.blocks.map((block) => ({ block, ...moving(block, sorted), see, color: this.color(layer.id) }));
  }

  /** Remembers where the tops of some blocks are. */
  #settle(crew: Crew["blocks"], z: number, high = 1) {
    for (const { block, x, y, h } of crew) this.#places.set(block.key, [x, y, z + h * high * (this.grown.get(block.key)?.size ?? 1)]);
  }

  #layer(layer: Sheet, { z, see, sorted }: Level, below: number) {
    const { pen } = this, high = z + sheet.thick, boxed = layer.id === "you", above = this.level("in").z - high, room = above < 0 ? glovebox.box.h : above;
    pen.see = see;
    if (see > 0.01) plain(pen, { name: layer.name, color: this.color(layer.id) }, z);
    if (boxed && see > 0.01) { pen.see = see; glovebox.glass(pen, high, room, this.color("you"), false); }
    // On the way out of the town, the blocks can already be seen when their sheet can't.
    const own = below + (see - below) * limit(sorted * 1.4), crew = this.#crew(layer, sorted, 1), inside = crew.filter((c) => c.block.part === "tailscale" && c.block.there);
    if (inside.length && see > 0.01) { pen.see = see * limit(sorted * 3 - 2) * (this.#faded("tailscale") ? 0.3 : 1); film(pen, inside, high, outside.tail.color); }
    if (own > 0.01) {
      pen.see = own;
      // Whatever matters can be seen well, even on a sheet that can't.
      if (this.focus && own > 0.1) for (const c of crew) if (this.focus.has(c.block.part)) c.see = Math.min(1, own * 3.4) / own;
      blocks(pen, { blocks: crew, z: high }, this.grown, this.#faded, this.spots);
      this.#settle(crew, high);
    }
    if (boxed && see > 0.01) {
      pen.see = see * limit(sorted * 3 - 2);
      glovebox.names(pen, crew.map((c) => ({ ...c, see: this.#faded(c.block.part) ? 0.3 : 1 })), high, (key) => (layer.blocks.find((b) => b.key === key)?.own.h ?? 0) * (this.grown.get(key)?.size ?? 1));
      pen.see = see;
      glovebox.glass(pen, high, room, this.color("you"), true);
    }
    pen.see = 1;
  }

  // ---- lines ----

  /** The places along a cable, for dots that go through it. */
  cable(id: string): string[] {
    const keys: string[] = [];
    while (this.#places.has(`${id}-${keys.length}`)) keys.push(`${id}-${keys.length}`);
    return keys;
  }

  /** A cable in the color of what it leads to. */
  #cable(id: string, name: LineName, places: Place[], color: string) {
    const see = (this.now.lines[name] ?? 0) * (this.order && !id.startsWith(this.order) ? 0.16 : 1);
    if (see < 0.01) return;
    for (const [i, place] of places.entries()) this.#places.set(`${id}-${i}`, place);
    this.pen.see = see;
    this.pen.wire(places, { width: 3.6 });
    this.pen.wire(places, { width: 1.8, color });
    this.pen.see = 1;
  }

  #cables() {
    const { pc, tail } = outside, at = (id: string) => this.level(id).z, back = pc.y - 4.2, side = pc.x - pc.w / 2;
    const [nixos, run, cloud, inside] = [at("nixos") + 0.3, at("run") + 0.3, at("cloud") + 0.45, at("in") + sheet.thick];
    this.#cable("nixos-tux", "nixos", [[24, pc.y - pc.d / 2, nixos], [24, homes.tux.d / 2, nixos]], this.color("nixos"));
    this.#cable("nixos-cachyos", "nixos", [[24, 14.6, nixos], [-21, 14.6, nixos], [-21, homes.cachyos.d / 2, nixos]], this.color("nixos"));
    this.#cable("git", "git", [[19.8, back, pc.h], [19.8, back, run], [19.8, sheet.d / 2, run]], this.color("run"));
    this.#cable("terraform", "terraform", [[23, back, pc.h], [23, back, cloud], [23, 12.8, cloud]], this.color("cloud"));
    this.#cable("terraform-tail", "terraform", [[side, 52, 4], [side - 3, 52, 4], [side - 3, 52, 0]], this.color("cloud"));
    // The private network goes up to those ten pods, past the left side of everything else.
    const seats = (this.layers.find((l) => l.id === "in")?.blocks ?? []).filter((b) => b.there && b.part === "tailscale").map((b) => b.own).toSorted((a, b) => a.x - b.x);
    if (seats[0]) this.#cable("tail", "tail", [[seats[0].x - seats[0].w * 0.6, seats[0].y, inside], [tail.left - 3, seats[0].y, inside], [tail.left - 3, seats[0].y, -0.5], [tail.left, seats[0].y, -0.5]], tail.color);
  }

  /** The lines that go out to Cloudflare. They end below the cloud, so they're drawn before it. */
  #tunnel(z: number) {
    const see = this.now.lines.tunnel ?? 0;
    if (see < 0.01) return;
    const seen = this.pen.see;
    this.pen.see = seen * see;
    for (const b of this.layers.find((l) => l.id === "in")?.blocks ?? []) {
      const from = b.part === "tunnel" && b.there ? this.place(b.key) : null;
      if (!from) continue;
      const to: Place = [from[0], from[1], z];
      this.pen.wire([from, to], { width: 4.4 });
      this.pen.wire([from, to], { width: 2, color: "#ffffff" });
    }
    this.pen.see = seen;
  }

  #lines(time: number) {
    const { pen, now } = this, { lines } = now, thin = (name: LineName, places: (Place | null)[], look: Parameters<Pen["wire"]>[1] = {}) => {
      const see = lines[name] ?? 0;
      if (see < 0.01 || places.some((p) => !p)) return;
      pen.see = see;
      pen.wire(places as Place[], { width: 1.3, ...look });
      pen.see = 1;
    };
    this.#cables();
    this.#programs(thin);
    this.#strings();
    this.#people();
    this.#dots(time);
  }

  /** Who may talk to the chosen part, and to whom it may talk. Each string is plugged into the one that gets asked. */
  #strings() {
    const { pen } = this, { eye } = pen, end = (part: string): Place | null => {
      const all = this.#blocks(part), it = all.find((b) => b.there) ?? all[0];
      return it ? this.place(it.key) : null;
    };
    const strings = this.rules.map(({ from, to }) => [end(from), end(to)]).filter((s): s is [Place, Place] => s[0] !== null && s[1] !== null).map(([a, b]) => {
      const up = 2 + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 0.16;
      return [eye.at(...a), eye.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + up * 2), eye.at(...b)] as const;
    });
    for (const [width, color] of [[4.2, "rgba(255,255,255,.75)"], [1.5, ink]] as const) for (const string of strings) pen.arc(string, width, color);
    for (const [, , to] of strings) pen.dot(to, 3.2);
  }

  /** What keyhole's programs have to do with each other, and with everything else. */
  #programs(thin: (name: LineName, places: (Place | null)[], look?: Parameters<Pen["wire"]>[1]) => void) {
    const top = (like: string) => { const b = this.highest("keyhole", like); return b && this.place(b.key); };
    const [keyhole, lookout, glove] = [top("keyhole"), top("lookout"), top("glove")], ground = this.level("kubernetes").z + sheet.thick;
    if (lookout) {
      const below: Place = [lookout[0], lookout[1], ground];
      this.#places.set("town", below);
      thin("look", [[lookout[0], lookout[1], this.level("you").z], below], { dash: [4, 4] });
    }
    thin("look", [lookout, keyhole], { width: 1.6 });
    thin("act", [keyhole, glove], { width: 1.6 });
    if (!glove) return;
    const edge: Place = [Math.sign(glove[0]) * glovebox.box.w / 2, glove[1], glove[2]];
    this.#places.set("box", edge);
    thin("act", [glove, edge], { width: 1.6 });
  }

  /** The visitor is above whatever they can reach: the cloud if it's there, or else the tunnel, or keyhole itself. */
  #people() {
    const see = this.now.lines.you ?? 0, top = (part: string, like: string) => { const b = this.highest(part, like); return b && this.place(b.key); };
    let to: Place | null = null;
    for (const [place, near] of [[top("keyhole", "keyhole"), 1], [top("tunnel", ""), this.level("in").see * 3.4], [this.place("cloud-names"), this.level("cloud").see]] as const) {
      if (place) to = to ? to.map((v, i) => between(v, place[i]!, limit(near))) as Place : [...place];
    }
    if (!to) return;
    const you: Place = [to[0], to[1], to[2] + 9 + 8 * limit(1 - this.level("in").see * 3.4 - this.level("cloud").see)];
    this.#places.set("you", you);
    if (see < 0.01) return;
    this.pen.see = see;
    this.pen.wire([you, to], { width: 1.4 });
    this.tag(this.pen.eye.at(...you), "You", true, 0);
    this.pen.see = 1;
  }

  #dots(time: number) {
    const { pen } = this, you = this.now.lines.you ?? 0;
    this.dots = this.dots.filter((d) => time - d.from < d.lasts * 1.35);
    for (const { path, from, lasts, kind, back, lost } of this.dots) {
      const stops = path.map((key) => this.spot(key)).filter((p) => p !== null);
      if (stops.length < 2 || time < from) continue;
      const way = back && !lost ? [...stops, ...stops.slice(0, -1).reverse()] : stops, t = (time - from) / lasts, here = along(way, t), late = limit((t - 1) / 0.35);
      pen.see = (1 - late) * (kind === "change" ? 1 : you);
      if (t < 1) {
        for (let i = 0; i < 6; i++) pen.line([along(way, Math.max(0, t - 0.024 * (i + 1))), along(way, Math.max(0, t - 0.024 * i))], 2.8 - i * 0.42);
      }
      if (lost && t >= 1) {
        const [x, y] = here;
        pen.line([[x - 6, y - 6], [x + 6, y + 6]], 3, trouble);
        pen.line([[x + 6, y - 6], [x - 6, y + 6]], 3, trouble);
      } else if (t < 1) { const [r, color] = dots[kind]; pen.dot(here, r, color || this.color("you"), ink, 2.2); }
    }
    pen.see = 1;
  }

  /** A name with a line to what it belongs to. */
  tag([x, y]: Point, text: string, strong = false, up = 30) {
    const { c } = this.pen;
    c.font = "600 14px Host, sans-serif";
    const w = Math.round(c.measureText(text).width) + 16, h = 25, left = limit(x - w / 2, this.soft + 6, this.width - w - 6), top = Math.max(this.cut + 6, y - up - h);
    if (up) this.pen.line([[x, y], [x, top + h - 1]], 1.4);
    c.beginPath();
    c.roundRect(left, top, w, h, 6);
    c.fillStyle = strong ? ink : paper;
    c.fill();
    c.strokeStyle = ink;
    c.lineWidth = 1.2;
    c.stroke();
    c.fillStyle = strong ? paper : ink;
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText(text, left + 8, top + h / 2 + 0.5);
  }

  /** What's at a point of the canvas, if there's anything. */
  hit(x: number, y: number): Spot | null {
    let best: Spot | null = null, least = 1;
    for (const s of this.spots) {
      const far = Math.hypot(s.x - x, s.y - y) / Math.max(17, s.r);
      if (far < least || far < 1 && best && s.r < best.r && far < 0.8) { best = s; least = far; }
    }
    return best;
  }
}
