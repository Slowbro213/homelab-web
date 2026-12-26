// The drawing. It follows the text, the visitor's hand, and the news from the homelab.
import { isOld, type News } from "../live/connection.ts";
import type { Homelab } from "../live/homelab.ts";
import { share, type Share } from "../live/pods.ts";
import type { Lamp, LogLine, Pod } from "../live/protocol.ts";
import { arrange, empty, slide, type Block, type Seat } from "../model/arrange.ts";
import * as glovebox from "../model/glovebox.ts";
import { isHome } from "../model/laptops.ts";
import { cut, edgeOf, type Logo } from "../model/logos.ts";
import { Model, type Dot, type Rule } from "../model/model.ts";
import { services } from "../model/outside.ts";
import { apart, blend, isLayer, layers, packed, passing, scenes, toward, type Scene, type Side } from "../model/scenes.ts";
import type { Growth, Spot } from "../model/sheets.ts";
import { limit, smooth, type Point } from "../model/space.ts";
import { all, calm, wide } from "./dom.ts";

export type Part = { id: string; title: string; zone: string; space: string; pods: string[]; usual: number; logo: string; face: string; signs: Record<string, string>; address: string };

const round = Math.PI * 2;

/** What matters in a chapter. Everything else in the drawing is faint. */
const matters: Record<string, string[]> = {
  cloudflare: ["cloud", "tunnel"], tailscale: ["tailscale"], pull: ["traefik", "tunnel", "keyhole", "glovebox"],
};

export class Stage {
  model: Model;
  /** The chapter that's on the screen. */
  here = "";
  /** Which pods belong to which part. */
  shares = new Map<string, Share>();
  /** Called when another chapter is on the screen, and when somebody taps on something. */
  moved: ((here: string) => void)[] = [];
  tapped: (part: string) => void = () => {};
  /** Called before every picture. Says whether there has to be another one. */
  before: ((now: number, passed: number) => boolean)[] = [];
  /** Moves what's on its way, before every picture. Says whether it goes on. */
  travel: ((now: number) => boolean) | null = null;
  #homelab: Homelab;
  #canvas: HTMLCanvasElement;
  #box: HTMLElement;
  #parts: Part[];
  #sections = [...document.querySelectorAll<HTMLElement>("[data-scene]")];
  #tops: number[] = [];
  /** Where the drawing starts on the page, how much of it is out of sight later, and where a chapter has to be to begin and to have begun. */
  #top = 0;
  #hidden = 0;
  #line = 0;
  #long = 1;
  #seats = new glovebox.Seats();
  #side: Side = -1;
  #goals = new Map<string, Growth>();
  #moves = new Map<Block, { own: Seat; town: Seat }>();
  #seen: { panel: News["panel"]; lamps: Lamp[] | null; old: boolean } | null = null;
  #title = "";
  /** Where the name of what's chosen is, if that's not at the block with its logo. */
  #named = "";
  #chosen = "";
  #pointed: Set<string> | null = null;
  /** The layers on the way of the request that somebody follows. */
  #passed = scenes.request!;
  #closed = false;
  #over: Spot | null = null;
  /** Where the pointer was seen last, for whoever keeps watch. */
  #pointer: { x: number; y: number } | null = null;
  #speed = 0;
  #aim = 0;
  #held: { x: number; id: number; moved: boolean; at: number } | null = null;
  #swiped = false;
  #dirty = true;
  #last = 0;
  #still = 0;
  #waiting: ReturnType<typeof setTimeout> | undefined;
  #began: number | null = null;

  constructor(canvas: HTMLCanvasElement, homelab: Homelab, parts: Part[], names: Record<string, string>) {
    const style = getComputedStyle(document.documentElement), color = (name: string) => style.getPropertyValue(`--${name}`).trim();
    this.#homelab = homelab;
    this.#canvas = canvas;
    this.#box = canvas.parentElement!;
    this.#parts = parts;
    this.model = new Model(canvas, { ...Object.fromEntries(["nixos", "kubernetes", ...layers].map((id) => [id, color(id)])), cloud: color("cloudflare") }, logos());
    this.model.layers = layers.map((id) => ({ id, name: names[id] ?? "", color: this.model.color(id), blocks: [] }));
    homelab.hear((news) => this.#hear(news));
    setInterval(() => this.#hear(homelab.news), 1000); // news gets old by itself
    this.#hands();
    const measure = new ResizeObserver(() => { this.model.resize(); this.#measure(); this.wake(); });
    for (const e of [canvas, ...document.querySelectorAll(".start, .chapters")]) measure.observe(e);
    this.model.resize();
    this.#measure();
    // Whoever comes to the top of the page sees how it's taken apart.
    if (scrollY < 40 && !location.hash && !calm.matches) this.model.now = packed; else this.#began = -Infinity;
    void document.fonts.load("600 20px Host").catch(() => {}).then(() => { this.#began ??= performance.now(); this.wake(); });
    requestAnimationFrame(this.#frame);
  }

  /** Draws again, because something has changed. */
  wake() {
    this.#dirty = true;
    this.#still = 0;
    if (this.#waiting === undefined) return;
    clearTimeout(this.#waiting);
    this.#waiting = undefined;
    requestAnimationFrame(this.#frame);
  }

  /** Shows where one part is and what it has to do with others, and nothing if there's no name. Its own name can be at one of its pods. A laptop has no layer, so something else has to say which one it's about. */
  choose(id: string, title = "", rules: Rule[] = [], at = "", layer = "") {
    this.#chosen = layer;
    this.model.chosen = id;
    this.model.rules = rules;
    this.#title = title;
    this.#named = at;
    this.wake();
  }

  /** Says what matters until the next chapter. Sheets without anything that matters step back, and so does everything but one `layer`. */
  point(parts: string[] | null, layer = "") {
    this.model.focus = parts && new Set(parts);
    this.#pointed = parts && (layer ? new Set([layer]) : this.#zones(parts));
    this.wake();
  }

  /** Whether a part or a laptop can be seen in this chapter, without going anywhere else for it. */
  shows(part: string): boolean { return this.#shows(toward(this.here, this.#side), part); }
  /** The parts on a layer. */
  parts(layer: string): string[] { return this.#parts.filter((p) => p.zone === layer).map((p) => p.id); }

  /** Puts everything back together, or takes it apart again. */
  close(closed: boolean) {
    this.#closed = closed;
    this.wake();
  }

  /** Lets a dot travel. Whoever asked for less motion reads the same in the text. */
  send(dot: Omit<Dot, "from" | "back"> & Partial<Dot>) {
    if (calm.matches) return;
    this.model.dots.push({ from: performance.now(), back: false, ...dot });
    this.wake();
  }

  /** Shows only what a request passes on its way, in the chapter about that. */
  passes(parts: string[]) {
    this.#passed = passing([...this.#zones(parts)]);
    this.wake();
  }

  /** Scrolls until a chapter is the one that's drawn, if it isn't yet. */
  reach(name: string) {
    const part = this.#reached(this.#sections.findIndex((s) => s.dataset.scene === name), scrollY);
    if (part <= 0.5) scrollBy({ top: (1 - part) * this.#long + 1 });
  }

  /** The name of a pod, to send something there. If it sleeps, or if nobody knows what runs, that's the name of a place. */
  pod(part: string, like = ""): string { return (this.model.main(part, like) ?? this.model.main(part, `asleep-${part}-${like}`) ?? this.model.main(part))?.key ?? ""; }
  /** The way that a question takes, as far as it can be seen. */
  way(to: string | null): string[] { return ["you", "cloud-names", "cloud-line", this.pod("tunnel"), this.pod("traefik", "traefik"), ...(to ? [to] : [])]; }

  /** The way of a line from the logs: Alloy picks it up on the laptop where it was written, Loki keeps it, and lookout tells keyhole about it. */
  road(writer: string, { on = "", pod }: LogLine): string[] {
    const alloy = this.model.layers.flatMap((l) => l.blocks).find((b) => b.part === "loki" && b.there && b.key.startsWith("alloy") && b.round === (on === "cachyos"));
    return [writer ? this.pod(writer, pod) : on, alloy?.key ?? "", this.pod("loki"), this.pod("keyhole", "lookout"), this.pod("keyhole", "keyhole"), "you"].filter(Boolean);
  }

  // ---- what's in it ----

  #hear(news: News) {
    const old = isOld(news, Date.now()), { lamps } = this.#homelab, { panel } = news;
    if (this.#seen && this.#seen.panel === panel && this.#seen.old === old && this.#seen.lamps === lamps) return;
    this.#seen = { panel, lamps, old };
    this.model.machines = old || !panel ? {} : Object.fromEntries(panel.machines.filter((m) => isHome(m.name)).map((m) => [m.name, m]));
    this.#seats.place(lamps, performance.now());
    if (panel) this.shares = share(this.#parts, panel.parts);
    this.#arrange();
    this.wake();
  }

  /** Gives everything that runs a place, and remembers how it has to look. */
  #arrange() {
    const { panel, old } = this.#seen!, goals = this.#goals;
    goals.clear();
    const box = this.#seats.all.map(({ lamp, home, gone }): Pod => {
      goals.set(lamp.id, {
        size: lamp.state === "starting" ? 0.55 : lamp.state === "waiting" ? 0.9 : 1, wire: lamp.state === "waiting",
        up: gone ? 14 : lamp.state === "stopping" ? 5 : 0,
      });
      return { name: lamp.id, on: home, state: "on", restarts: 0, since: null, cpu: null, memory: 9 };
    });
    let blocks: Map<string, Block[]>;
    if (panel) {
      blocks = arrange(layers.map((id) => ({
        id, crowds: this.#parts.filter((p) => p.zone === id).map(({ id, logo, face, signs }) => {
          const { pods, asleep } = this.shares.get(id)!;
          if (id !== "glovebox") for (const p of pods) goals.set(p.name, { size: p.state === "starting" ? 0.4 : 1, up: 0, wire: old });
          return { part: id, pods: id === "glovebox" ? box : pods, asleep, logo, face, signs };
        }),
      })));
    } else {
      blocks = empty(layers.map((id) => ({ id, parts: this.#parts.filter((p) => p.zone === id && !(p.id === "glovebox" && box.length)) })));
      if (box.length) blocks.get("you")!.push(...arrange([{ id: "you", crowds: [{ part: "glovebox", pods: box, asleep: [] }] }]).get("you")!);
    }
    glovebox.settle(blocks.get("you")!, this.#seats);
    this.#side = glovebox.side(blocks.get("you")!);

    // Whoever was there before goes to the new place instead of jumping there.
    const known = new Map(this.model.layers.flatMap((l) => l.blocks).map((b) => [b.key, b]));
    this.#moves.clear();
    for (const layer of this.model.layers) {
      layer.blocks = blocks.get(layer.id)!.map((block) => {
        const was = known.get(block.key);
        if (!was || calm.matches) return block;
        const shown = { ...block, own: was.own, town: was.town };
        this.#moves.set(shown, { own: block.own, town: block.town });
        return shown;
      });
    }
    const keys = new Set(this.model.layers.flatMap((l) => l.blocks).map((b) => b.key));
    for (const key of this.model.grown.keys()) if (!keys.has(key)) this.model.grown.delete(key);
  }

  /** Lets everything become what it should be. Says whether something still moves. */
  #grow(passed: number, now: number): boolean {
    let moving = this.#moves.size > 0;
    const near = (speed: number) => calm.matches ? 1 : 1 - Math.exp(-passed / speed);
    for (const [block, to] of this.#moves) {
      const [own, a] = slide(block.own, to.own, near(180)), [town, b] = slide(block.town, to.town, near(180));
      Object.assign(block, { own, town });
      if (a + b < 0.02) { Object.assign(block, to); this.#moves.delete(block); }
    }
    // Before it's taken apart, there's no room for blocks between the sheets.
    const closed = this.#closed || this.model.now === packed;
    for (const { blocks } of this.model.layers) for (const { key, there } of blocks) {
      const goal = this.#goals.get(key);
      if (!goal || !there) continue;
      let g = this.model.grown.get(key);
      if (!g) this.model.grown.set(key, g = { size: 0, up: 0, wire: goal.wire });
      g.wire = goal.wire;
      for (const [what, speed] of [["size", 150], ["up", 210]] as const) {
        const to = closed ? 0 : goal[what];
        if (Math.abs(g[what] - to) < 0.004) g[what] = to; else { g[what] += (to - g[what]) * near(speed); moving = true; }
      }
    }
    if (this.#seats.clear(now)) { this.#arrange(); moving = true; }
    return moving || this.#seats.all.some((s) => s.gone);
  }

  // ---- the text beside it ----

  #measure() {
    const y = scrollY, bottom = (this.#hidden = wide.matches ? 0 : Math.max(0, -parseFloat(getComputedStyle(this.#box).top)), wide.matches ? 0 : this.#box.offsetHeight - this.#hidden);
    this.#top = this.#sections[0]!.getBoundingClientRect().bottom + y;
    this.#tops = this.#sections.map((s) => s.getBoundingClientRect().top + y);
    this.#line = wide.matches ? innerHeight * 0.62 : bottom + (innerHeight - bottom) * 0.62;
    this.#long = wide.matches ? innerHeight * 0.5 : Math.min(230, (innerHeight - bottom) * 0.56);
  }

  /** How much of a chapter is reached: nothing (0), or all of it (1). It's the one on the screen from the middle on. */
  #reached(section: number, y: number) { return limit((y + this.#line - this.#tops[section]!) / this.#long); }

  /** What the drawing should look like for this place on the page. */
  #goal(y: number): Scene {
    let goal = scenes.start!, here = "start";
    for (const [i, section] of this.#sections.entries()) {
      if (i === 0) continue;
      const t = this.#reached(i, y);
      if (t === 0) break;
      goal = blend(goal, section.dataset.scene === "request" ? this.#passed : toward(section.dataset.scene!, this.#side), smooth(t));
      if (t > 0.5) here = section.dataset.scene!;
    }
    // At the very end there's no more text that could move up.
    if (y > 200 && y + innerHeight > document.documentElement.scrollHeight - 4) goal = scenes[here = "all"]!;
    if (here !== this.here) {
      this.here = here;
      this.#aim = Math.round(this.#aim / round) * round;
      this.model.focus = matters[here] ? new Set(matters[here]) : null;
      this.model.dots = [];
      this.#pointed = null;
      this.#closed = false;
      for (const tell of this.moved) tell(here);
    }
    if (this.#closed) return packed;
    const { chosen, rules } = this.model, about = chosen ? this.#zones([chosen, ...rules.flatMap((r) => [r.from, r.to])]) : this.#pointed, seen = about?.size || !this.#chosen ? about : new Set([this.#chosen]);
    if (chosen && !this.#shows(goal, chosen)) return toward(this.#home(chosen), this.#side);
    if (!seen?.size) return goal;
    return { ...goal, at: Object.fromEntries(Object.entries(goal.at).map(([id, level]) => [id, isLayer(id) && !seen.has(id) && level.see > 0.5 ? { ...level, see: level.see * 0.34 } : level])) };
  }

  #zone(part: string) { return this.#parts.find((p) => p.id === part)?.zone; }
  #zones(parts: string[]) { return new Set(parts.map((p) => this.#zone(p)).filter((z) => z !== undefined)); }
  /** The scene in which a part can be seen best. */
  #home(part: string) { return this.#zone(part) ?? (part.startsWith("cloud-") ? "cloudflare" : "tailscale"); }

  #shows({ at, town }: Scene, part: string): boolean {
    const zone = this.#zone(part), good = (id: string) => (at[id]?.see ?? 0) > 0.6;
    if (!zone) return good(part.startsWith("cloud-") ? "cloud" : part);
    return at[zone] ? good(zone) && at[zone].sorted > 0.6 : good("kubernetes") && town > 0.6;
  }

  // ---- hands ----

  #hands() {
    const canvas = this.#canvas;
    canvas.addEventListener("pointerdown", (e) => {
      this.#held = { x: e.clientX, id: e.pointerId, moved: false, at: e.timeStamp };
      this.#speed = 0;
      this.#swiped = false;
      this.#follow(e);
    });
    canvas.addEventListener("pointermove", (e) => {
      const held = this.#held;
      this.#follow(e);
      if (!held || held.id !== e.pointerId) return this.#hover(e);
      const dx = e.clientX - held.x;
      if (!held.moved && Math.abs(dx) < 7) return;
      if (!held.moved) { held.moved = this.#swiped = true; canvas.setPointerCapture(e.pointerId); this.#hover(null); }
      const by = dx * (wide.matches ? 0.005 : 0.0075);
      this.#speed = by / Math.max(8, e.timeStamp - held.at);
      this.#aim += by;
      Object.assign(held, { x: e.clientX, at: e.timeStamp });
      this.wake();
    });
    const free = (e: PointerEvent) => {
      if (this.#held?.id !== e.pointerId) return;
      // Whoever holds still before letting go doesn't want it to spin.
      if (e.timeStamp - this.#held.at > 80 || calm.matches) this.#speed = 0;
      this.#held = null;
      this.wake();
    };
    canvas.addEventListener("pointerup", free);
    canvas.addEventListener("pointercancel", free);
    canvas.addEventListener("pointerleave", (e) => { this.#hover(null); if (e.pointerType === "mouse") this.#follow(null); });
    canvas.addEventListener("click", (e) => { if (!this.#swiped) this.tapped(this.#at(e)?.part ?? ""); });
    canvas.addEventListener("keydown", (e) => {
      const by = e.key === "ArrowLeft" ? -0.3 : e.key === "ArrowRight" ? 0.3 : 0;
      if (!by) return;
      e.preventDefault();
      this.#aim += by;
      this.wake();
    });
    // The drawing looks at the page only now and then while nothing moves, so it has to hear when somebody starts to scroll.
    for (const event of ["wheel", "touchmove", "keydown"] as const) addEventListener(event, () => { this.#still = 0; if (this.#waiting !== undefined) this.wake(); }, { passive: true });
  }

  #at(e: MouseEvent): Spot | null {
    const box = this.#canvas.getBoundingClientRect(), spot = this.model.hit(e.clientX - box.left, e.clientY - box.top);
    return spot && { ...spot, part: spot.key in cloudKeys ? spot.key : spot.part };
  }

  #hover(e: PointerEvent | null) {
    const spot = e?.pointerType === "mouse" ? this.#at(e) : null;
    if (spot?.key === this.#over?.key) return;
    this.#over = spot;
    this.#canvas.toggleAttribute("data-over", spot !== null);
    this.wake();
  }

  #follow(e: PointerEvent | null) {
    const box = this.#canvas.getBoundingClientRect();
    this.#pointer = e && { x: e.clientX - box.left, y: e.clientY - box.top };
    if ((this.model.level("watch").see) > 0.3) this.wake();
  }

  /** The eye looks at what somebody has chosen, or else at whoever is there. Says whether it still moves. */
  #gaze(passed: number): boolean {
    const { model } = this, { gaze, pen: { eye } } = model, { see, z } = model.level("watch");
    if (see < 0.01) return false;
    let to: Point = [0, 0];
    const it = model.chosen ? model.main(model.chosen) : null, seat = it && this.#zone(it.part) === "watch" ? it.own : null;
    if (seat) to = [seat.x, seat.y];
    else if (this.#pointer && !calm.matches) {
      const [cx, cy] = eye.at(0, 0, z), dx = (this.#pointer.x - cx) / eye.scale, dy = (this.#pointer.y - cy) / eye.scale / eye.flat;
      to = [dx * eye.cos + dy * eye.sin, dy * eye.cos - dx * eye.sin];
    }
    const long = Math.max(1, Math.hypot(...to) / 14), by = calm.matches ? 1 : 1 - Math.exp(-passed / 90), before = `${gaze}`;
    to = [to[0] / 14 / long, to[1] / 14 / long];
    if (Math.hypot(to[0] - gaze[0], to[1] - gaze[1]) < 0.004) model.gaze = to; else model.gaze = [gaze[0] + (to[0] - gaze[0]) * by, gaze[1] + (to[1] - gaze[1]) * by];
    return `${model.gaze}` !== before;
  }

  // ---- time ----

  #frame = (now: number) => {
    const { model } = this, passed = limit(now - this.#last, 1, 60), y = scrollY;
    this.#last = now;
    const goal = this.#goal(y), before = model.now;
    if (this.#began === null) model.now = before;
    else if (now - this.#began < flight) model.now = blend(packed, goal, ease(limit((now - this.#began - hold) / (flight - hold))));
    else model.now = apart(before, goal) < 0.004 ? goal : blend(before, goal, calm.matches ? 1 : 1 - Math.exp(-passed / 95));

    if (!this.#held && this.#speed) {
      this.#aim += this.#speed * passed;
      this.#speed *= Math.exp(-passed / 260);
      if (Math.abs(this.#speed) < 0.00004) this.#speed = 0;
    }
    const turning = Math.abs(this.#aim - model.turned) > 0.0008;
    model.turned = turning ? model.turned + (this.#aim - model.turned) * (calm.matches ? 1 : 1 - Math.exp(-passed / (this.#held ? 30 : 120))) : this.#aim;

    const cut = limit(y - this.#top, 0, this.#hidden), growing = this.#grow(passed, now), looking = this.#gaze(passed);
    const more = this.before.map((b) => b(now, passed)).some(Boolean);
    const changed = growing || looking || turning || more || this.#dirty || model.now !== before || cut !== model.cut || this.#speed !== 0;
    const going = this.travel?.(now) ?? false;
    if (!going) this.travel = null;
    if (changed || model.dots.length || going) {
      model.cut = cut;
      this.#dirty = false;
      this.#still = 0;
      this.#label();
      model.draw(now, changed);
    } else this.#still += passed;
    // Nobody needs sixty looks a second at something that doesn't move.
    if (this.#still < 1500) requestAnimationFrame(this.#frame);
    else this.#waiting = setTimeout(() => { this.#waiting = undefined; requestAnimationFrame(this.#frame); }, 110);
  };

  #label() {
    const { model } = this, over = this.#over, { chosen } = model;
    model.labels = [];
    // The browser window shows the address of whatever somebody looks at.
    const shown = this.#parts.find((p) => p.zone === "visit" && p.id === (chosen || over?.part));
    model.address = shown?.address || "*.thanaspapa.com";
    const place = (part: string) => model.main(part)?.key ?? part;
    if (over && over.part !== chosen) {
      const title = this.#parts.find((p) => p.id === over.part)?.title;
      if (title) model.labels.push({ at: over.key, text: title });
    }
    if (chosen && this.#title) model.labels.push({ at: this.#named && model.place(this.#named) ? this.#named : place(chosen), text: this.#title, strong: true });
  }
}

/** The page has the logos for its names, and the drawing cuts its blocks out of the same ones. */
function logos(): Map<string, Logo> {
  return new Map(all<SVGSymbolElement>("#logos symbol").map(({ id, children }) => {
    const [edge, ink] = children as unknown as [SVGPathElement, SVGPathElement], print = new Path2D();
    print.addPath(new Path2D(ink.getAttribute("d")!), ink.transform.baseVal.consolidate()!.matrix);
    return [id.slice("logo-".length), cut(edgeOf(edge.getAttribute("d")!), print, ink.getAttribute("fill-rule") === "evenodd" ? "evenodd" : "nonzero")];
  }));
}

const cloudKeys = Object.fromEntries(Object.keys(services).map((id) => [`cloud-${id}`, true]));
/** How long it takes to fly apart in the beginning, and how long it's still in one piece, in milliseconds. */
const flight = 2100, hold = 450;
const ease = (t: number) => 1 - (1 - t) ** 3.2;
