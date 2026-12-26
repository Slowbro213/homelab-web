// Where each part stands on its own sheet: the one with the logo has a place that's made for it, and the rest gather around it.
import type { Point } from "./space.ts";

export type Room = { x: number; y: number; w: number; d: number };
type Plan = {
  /** The place of the logo, and how wide it is. */
  at: Point; size: number;
  /** Where the others can stand, and how much room each of them gets at most. */
  crew?: Room; big?: number;
  /** They stand in a circle around the logo instead, so far from it. */
  ring?: number;
};

/** Falco isn't in here, because it isn't drawn. Strangers don't need to know whether that one is awake. */
export const plans: Record<string, Plan> = {
  // A drawer with a compartment for each
  longhorn: { at: [-34.4, -7.6], size: 9, crew: { x: -28.4, y: -0.4, w: 25.6, d: 25.4 }, big: 5.4 },
  postgres: { at: [-4.7, -6.6], size: 9, crew: { x: -4.7, y: 6.2, w: 17, d: 8.6 }, big: 7.6 },
  redis: { at: [12, -7], size: 8 }, nats: { at: [23.8, -7], size: 7.6 }, rustfs: { at: [35.4, -7], size: 7.6 },
  zot: { at: [12, 5.8], size: 7.8 }, vault: { at: [23.8, 5.8], size: 8 }, velero: { at: [35.4, 5.8], size: 7.6 },
  // An eye, with nobody in front of the pupil
  prometheus: { at: [-22.5, -6.6], size: 9.6, crew: { x: -26.5, y: 0, w: 25, d: 23 }, big: 5.4 },
  loki: { at: [20.4, -8.2], size: 9, crew: { x: 25.5, y: -8, w: 21, d: 13 }, big: 5 },
  kyverno: { at: [21, 7], size: 8.6, crew: { x: 26.5, y: 7.4, w: 16, d: 9 }, big: 5 },
  disks: { at: [35.6, 0.2], size: 7, crew: { x: 42, y: 0.2, w: 5.4, d: 5.4 }, big: 5.4 },
  // Three wheels
  argocd: { at: [-30, 3], size: 10.4, ring: 10.4, big: 4.6 },
  kubernetes: { at: [-0.2, -9.4], size: 7.6, crew: { x: 0, y: -9.6, w: 21, d: 7 }, big: 3.6 },
  keda: { at: [-5.6, 2.6], size: 6.8, crew: { x: -10.6, y: -1.8, w: 3.6, d: 3.6 }, big: 3.6 },
  cloudnativepg: { at: [5.4, 2.6], size: 7, crew: { x: 10.6, y: -1.8, w: 3.6, d: 3.6 }, big: 3.6 },
  "alarm-clock": { at: [24.6, -2.6], size: 7.4 }, "vault-operator": { at: [35.6, -2.6], size: 7.4 }, runner: { at: [24.6, 8.2], size: 7.6 }, pgadmin: { at: [35.6, 8.2], size: 7.4 },
  // A browser window
  dedup: { at: [-32.6, -4.6], size: 9, crew: { x: -25, y: 1.4, w: 27, d: 22 }, big: 5.2 },
  "programming-club": { at: [-4.4, -4.6], size: 8.4, crew: { x: 0, y: 1.4, w: 19, d: 22 }, big: 5.2 },
  gitea: { at: [17.4, -5], size: 8.6, crew: { x: 20, y: -4.4, w: 13.4, d: 10.6 }, big: 4 },
  chess: { at: [32.4, -5], size: 8, crew: { x: 32.3, y: -2.2, w: 11, d: 12.4 }, big: 4 },
  ghosts: { at: [17.4, 7.2], size: 8 }, whoami: { at: [32.4, 7.2], size: 7.6 },
  // A doormat
  tailscale: { at: [-32, -5], size: 9, crew: { x: -26.4, y: -2.6, w: 25, d: 18 }, big: 5.2 },
  tunnel: { at: [-6.4, -6], size: 8.8, crew: { x: -6.4, y: 4, w: 8.8, d: 8.8 }, big: 8.8 },
  traefik: { at: [7.6, -5], size: 8.8, crew: { x: 7.6, y: 5.4, w: 9.6, d: 5 }, big: 4.8 },
  authentik: { at: [21, -5], size: 8.8, crew: { x: 21, y: 5.4, w: 7, d: 7 }, big: 7 },
  certificates: { at: [33, -5], size: 8.8, crew: { x: 32, y: 4, w: 11.4, d: 6 }, big: 3.8 },
};

/** So many places in a room, as big as they can be, next to a piece that already stands there. The nearest ones to it are taken first. */
export function around(n: number, { x, y, w, d }: Room, [px, py]: Point, taken: number, big: number): { x: number; y: number; w: number }[] {
  for (let size = big; n > 0 && size > 0.4; size *= 0.97) {
    const cols = Math.floor(w / size + 1e-9), rows = Math.floor(d / size + 1e-9), free: { x: number; y: number; far: number }[] = [];
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const cx = x + (col - (cols - 1) / 2) * size, cy = y + (row - (rows - 1) / 2) * size, far = Math.hypot(cx - px, cy - py);
      if (far > (taken + size * 0.84) / 2) free.push({ x: cx, y: cy, far });
    }
    if (free.length >= n) return free.toSorted((a, b) => a.far - b.far).slice(0, n).map(({ x, y }) => ({ x, y, w: size * 0.8 }));
  }
  return [];
}

/** The same, in a circle. */
export function circle(n: number, [px, py]: Point, r: number, big: number): { x: number; y: number; w: number }[] {
  const size = Math.min(big, 2 * r * Math.sin(Math.PI / Math.max(n, 2)));
  return Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2 - Math.PI / 2; return { x: px + Math.cos(a) * r, y: py + Math.sin(a) * r, w: size * 0.8 }; });
}
