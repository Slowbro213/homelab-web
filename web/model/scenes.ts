// What the model shows in each chapter, and everything in between.
import { between, type Place, type View } from "./space.ts";

/** How high something floats, and how well it can be seen. Whatever isn't `sorted` still stands in the town. */
export type Level = { z: number; see: number; sorted: number };
export type LineName = "you" | "tunnel" | "nixos" | "git" | "terraform" | "tail" | "look" | "act" | "logs";
export type Scene = {
  view: View;
  at: Record<string, Level>;
  /** How far each laptop is open. */
  open: { cachyos: number; tux: number };
  /** How well the versions of NixOS from before can be seen, how high the town is, and how well the gates of the guards can be seen. */
  before: number; town: number; gates: number;
  lines: Partial<Record<LineName, number>>;
};

/** From where the whole stack is looked at, and from where a single sheet is, so that it fills more of the screen. */
const far = { yaw: -0.62, pitch: 0.55 }, near = { yaw: -0.8, pitch: 0.62 };
export const layers = ["keep", "watch", "run", "visit", "you", "in"] as const;
export const isLayer = (id: string) => (layers as readonly string[]).includes(id);

type Short = { look: Place; wide: number; high: number; yaw: number; pitch: number; open?: Partial<Scene["open"]>; before?: number; town?: number; gates?: number; lines?: Scene["lines"]; at: Record<string, [z: number, see?: number, sorted?: number]> };
const scene = ({ look, wide, high, yaw, pitch, at, open, lines = {}, before = 0, town = 1, gates = 0 }: Short): Scene => ({
  view: { look, wide, high, yaw, pitch },
  at: Object.fromEntries(Object.entries(at).map(([id, [z, see = 1, sorted = 1]]) => [id, { z, see, sorted }])),
  open: { cachyos: 0, tux: 0, ...open }, before, town, gates, lines,
});

const both = { cachyos: [0] as [number], tux: [0] as [number] };
/** All layers, with only so much room between them. */
const stack = { nixos: [8], kubernetes: [15], keep: [26], watch: [40], run: [54], visit: [68], you: [82], in: [99] } satisfies Short["at"];
const cables = { nixos: 1, git: 1, terraform: 1, tail: 1 };

/** A layer that's taken out of the town, while those from before go up and away. */
const pulled = (id: (typeof layers)[number], done: string[]): Scene => scene({
  ...near, look: [0, 0, 34], wide: 82, high: 84,
  at: { kubernetes: [17, 0.5], ...Object.fromEntries(done.map((d) => [d, [100, 0] as [number, number]])), [id]: [45] },
});

const whole = scene({ ...far, look: [13.8, 9.8, 51], wide: 124, high: 140, at: { ...both, ...stack, cloud: [116], tailnet: [0], phone: [0], pc: [0] }, lines: { you: 1, tunnel: 1, ...cables } });

export const scenes: Record<string, Scene> = {
  start: whole,
  closed: scene({ ...near, look: [0, 0, 2], wide: 82, high: 56, town: 0, at: { ...both, ...Object.fromEntries(Object.keys(stack).map((id) => [id, [2, 0] as [number, number]])) } }),
  cachyos: scene({ look: [-21, 0, 12.8], wide: 46, high: 51, yaw: -0.5, pitch: 0.6, town: 0, open: { cachyos: 1 }, at: { cachyos: [0], tux: [0, 0] } }),
  tux: scene({ look: [21, 0, 12.8], wide: 46, high: 51, yaw: -0.74, pitch: 0.6, town: 0, open: { tux: 1 }, at: { cachyos: [0, 0], tux: [0] } }),
  nixos: scene({ ...near, look: [0, 0, 9], wide: 82, high: 66, before: 1, town: 0, at: { ...both, nixos: [18] } }),
  kubernetes: scene({ ...near, look: [0, 0, 15], wide: 82, high: 76, at: { ...both, nixos: [8, 0.8], kubernetes: [23] } }),
  keep: pulled("keep", []),
  watch: pulled("watch", ["keep"]),
  run: pulled("run", ["keep", "watch"]),
  visit: pulled("visit", ["keep", "watch", "run"]),
  in: pulled("in", ["keep", "watch", "run", "visit"]),
  cloudflare: scene({ look: [0, 0, 31], wide: 84, high: 74, yaw: -0.7, pitch: 0.6, at: { in: [16, 0.6], cloud: [50] }, lines: { you: 1, tunnel: 1 } }),
  request: passing(["you", "in"]),
  tailscale: scene({ yaw: far.yaw, pitch: 0.66, look: [13.1, 10.9, 16], wide: 124, high: 92, town: 0, at: { ...both, in: [34], tailnet: [0], pc: [0], phone: [0] }, lines: { tail: 1 } }),
  brain: scene({ yaw: far.yaw, pitch: 0.6, look: [13.8, 9.8, 28], wide: 124, high: 104, town: 0, at: { ...both, nixos: [10], run: [37], cloud: [67], tailnet: [0], phone: [0], pc: [0] }, lines: { nixos: 1, git: 1, terraform: 1 } }),
  change: scene({ ...far, look: [12, 8.9, 31.7], wide: 117, high: 100, at: { keep: [2], watch: [16], run: [30], visit: [44], you: [58], pc: [0] }, lines: { git: 1 } }),
  you: scene({ look: [-19, 0, 31], wide: 58, high: 74, yaw: -0.74, pitch: 0.6, at: { kubernetes: [6, 0.8], you: [38] }, lines: { you: 1, look: 1, act: 1 } }),
  pull: scene({ look: [-5.5, 0, 43], wide: 65, high: 78, yaw: -0.68, pitch: 0.58, at: { kubernetes: [6, 0.16], you: [30], in: [62, 0.3] }, lines: { you: 1 } }),
  guards: scene({ look: [0, 0, 15], wide: 74, high: 78, yaw: -1.02, pitch: 0.52, town: 0, gates: 1, at: { kubernetes: [4] } }),
  lines: scene({ ...far, look: [0, 0, 47], wide: 90, high: 124, at: { ...both, nixos: [8], kubernetes: [14], keep: [24], watch: [37], run: [58], visit: [72], you: [89] }, lines: { you: 1, logs: 1 } }),
  log: scene({ ...far, look: [0, 0, 51], wide: 90, high: 128, at: { ...both, ...stack } }),
  all: whole,
};

/** Only the layers that a request passes on its way from the cloud, above the laptops that it's going to. */
export function passing(ids: string[]): Scene {
  const at: Short["at"] = { ...both };
  let z = 14;
  // The glass box is higher than anything else.
  for (const id of layers) if (ids.includes(id)) { at[id] = [z]; z += id === "you" ? 27 : id === "in" ? 25 : 18; }
  return scene({ look: [0, 0, z / 2 - 1], wide: 90, high: z * 0.86 + 50, yaw: -0.7, pitch: 0.58, town: 0, at: { ...at, cloud: [z] }, lines: { you: 1, tunnel: 1 } });
}

/** Where keyhole's programs are: on the left (-1), on the right (1), or on both sides (0). */
export type Side = -1 | 0 | 1;

/** A scene. Those about keyhole look at whichever laptop its programs run on. */
export function toward(name: string, side: Side): Scene {
  const scene = scenes[name]!, { view } = scene, [x, y, z] = view.look;
  if (side === -1 || name !== "you" && name !== "pull") return scene;
  return { ...scene, view: side ? { ...view, look: [-x, y, z] } : { ...view, look: [0, y, z], wide: 84 } };
}

/** All of it in one piece, before it's taken apart: every sheet lies on the one below. */
export const packed: Scene = scene({
  ...far, look: [12.6, 11.6, 4], wide: 124, high: 78, town: 0,
  at: { ...both, nixos: [2.2], kubernetes: [2.8], keep: [3.4], watch: [4], run: [4.6], visit: [5.2], you: [5.8], in: [6.4], cloud: [7], tailnet: [0], phone: [0], pc: [0] },
});

/** Somewhere between two scenes. Whatever is only in one of them comes from the Kubernetes sheet, or goes back there. */
export function blend(a: Scene, b: Scene, t: number): Scene {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const mid = (p: number, q: number) => between(p, q, t), at: Scene["at"] = {}, lines: Scene["lines"] = {};
  for (const id of new Set([...Object.keys(a.at), ...Object.keys(b.at)])) {
    const p = a.at[id] ?? gone(a, b.at[id]!, id), q = b.at[id] ?? gone(b, a.at[id]!, id);
    at[id] = { z: mid(p.z, q.z), see: mid(p.see, q.see), sorted: mid(p.sorted, q.sorted) };
  }
  for (const name of new Set([...Object.keys(a.lines), ...Object.keys(b.lines)]) as Set<LineName>) lines[name] = mid(a.lines[name] ?? 0, b.lines[name] ?? 0);
  const [v, w] = [a.view, b.view];
  return {
    view: {
      look: [mid(v.look[0], w.look[0]), mid(v.look[1], w.look[1]), mid(v.look[2], w.look[2])],
      yaw: mid(v.yaw, w.yaw), pitch: mid(v.pitch, w.pitch), wide: mid(v.wide, w.wide), high: mid(v.high, w.high),
    },
    at, lines, open: { cachyos: mid(a.open.cachyos, b.open.cachyos), tux: mid(a.open.tux, b.open.tux) },
    before: mid(a.before, b.before), town: mid(a.town, b.town), gates: mid(a.gates, b.gates),
  };
}

/** Where something is that a scene doesn't mention. */
function gone(scene: Scene, other: Level, id: string): Level {
  const ground = scene.at.kubernetes;
  if (ground && isLayer(id)) return { z: ground.z, see: 0, sorted: 0 };
  return { z: other.z, see: 0, sorted: other.sorted };
}

/** How far two scenes are from each other, to know when nothing moves any more. */
export function apart(a: Scene, b: Scene): number {
  const far = [a.view.look[0] - b.view.look[0], a.view.look[1] - b.view.look[1], a.view.look[2] - b.view.look[2], (a.view.yaw - b.view.yaw) * 30, (a.view.pitch - b.view.pitch) * 30, a.view.wide - b.view.wide, a.view.high - b.view.high, (a.open.cachyos - b.open.cachyos) * 20, (a.open.tux - b.open.tux) * 20, (a.before - b.before) * 10, (a.town - b.town) * 10, (a.gates - b.gates) * 10];
  for (const id of new Set([...Object.keys(a.at), ...Object.keys(b.at)])) {
    const p = a.at[id], q = b.at[id];
    if (!p || !q) { far.push(Math.max(p?.see ?? 0, q?.see ?? 0) * 10); continue; }
    if (p.see > 0.01 || q.see > 0.01) far.push(p.z - q.z, (p.sorted - q.sorted) * 10);
    far.push((p.see - q.see) * 10);
  }
  for (const name of new Set([...Object.keys(a.lines), ...Object.keys(b.lines)]) as Set<LineName>) far.push(((a.lines[name] ?? 0) - (b.lines[name] ?? 0)) * 10);
  return Math.max(...far.map(Math.abs));
}
