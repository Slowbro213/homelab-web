// What the cluster uses and what isn't in it: Cloudflare, Tailscale, my PC and my phone.
import { ink, lighter, paper } from "./ink.ts";
import { print, type Logo } from "./logos.ts";
import type { Pen } from "./pen.ts";
import type { Spot } from "./sheets.ts";
import { bubbles, corners, rounded, type Place } from "./space.ts";

// ---- Cloudflare ----

const cloud = bubbles([[-27.5, 4.2, 9.6], [-13, -3.4, 13.4], [8.5, -5.4, 16.2], [27, 2.8, 11]], [0, 2]);
export const cloudThick = 0.9;

/** What Cloudflare does for the homelab. */
export const services: Record<string, { x: number; y: number; w: number; name: string }> = {
  names: { x: -13.3, y: -7.6, w: 10.8, name: "Names" }, guard: { x: 0.1, y: -7.6, w: 10.8, name: "Guard" }, site: { x: 16.2, y: -7.6, w: 16.2, name: "My website" },
  line: { x: -22.4, y: 3.2, w: 14.6, name: "Tunnel" }, copies: { x: -5.4, y: 3.2, w: 14.6, name: "Backups" }, key: { x: 11.6, y: 3.2, w: 14.6, name: "Vault's key" }, page: { x: 28.2, y: 3.2, w: 13.8, name: "This page" },
};
const deep = 7.4, tiles = new Map(Object.values(services).map((s) => [s.w, rounded(s.w, deep, 1.1, 3)]));
export const top = (id: string, z: number): Place => [services[id]!.x, services[id]!.y, z + cloudThick + 1];

export function cloudflare(pen: Pen, z: number, color: string, chosen: string, faded: boolean, spots: Spot[] | null) {
  pen.slab(cloud, 0, 0, z, cloudThick, color, { top: lighter(color, 0.3, 0.86), soft: true });
  pen.on([0, 0, z + cloudThick], (c) => {
    c.fillStyle = "rgba(255,255,255,.2)";
    c.beginPath();
    for (const [from, long] of [[2, 7], [11.5, 1.8]] as const) { c.moveTo(from + 4, -18); c.lineTo(from + long + 4, -18); c.lineTo(from + long - 5, 12.4); c.lineTo(from - 5, 12.4); c.closePath(); }
    c.save(); c.clip(); c.fillRect(-40, -11.6, 80, 24); c.restore();
  });
  const seen = pen.see, { eye } = pen;
  for (const [id, { x, y, w, name }] of Object.entries(services).toSorted(([, a], [, b]) => eye.near(a.x, a.y) - eye.near(b.x, b.y))) {
    pen.see = seen * (faded || chosen && chosen !== id ? 0.35 : 1);
    pen.slab(tiles.get(w)!, x, y, z + cloudThick, 1, color, { top: chosen === id ? paper : lighter(color, 0.62), width: 0.9 });
    pen.write(name, [x, y, z + cloudThick + 1], 2.5);
    if (spots && pen.see > 0.5) { const [px, py] = eye.at(x, y, z + cloudThick + 1); spots.push({ key: `cloud-${id}`, part: "cloudflare", x: px, y: py, r: w * eye.scale * 0.42 }); }
  }
  pen.see = seen;
  pen.write("Cloudflare", [1, 9.8, z + cloudThick], 3.1);
}

// ---- Tailscale ----

/** The private network is what all my devices stand on: both laptops, the phone next to them, and the PC in front. */
const plate = corners([[53, 60], [12.5, 60], [12.5, 23], [-43, 23], [-43, -15.5], [53, -15.5]], 3.4);
export const tail = { left: -43, thick: 1, color: "#2b2d33" };

export function tailscale(pen: Pen, logo: Logo | undefined, spots: Spot[] | null) {
  pen.slab(plate, 0, 0, -tail.thick, tail.thick, tail.color, { top: tail.color });
  if (logo) print(pen, logo, pen.eye.at(-37.6, 17.4, 0), 5.6 / 24 * pen.eye.scale, paper);
  pen.write("Tailscale", [-20.6, 17.4, 0], 5.4, { color: paper });
  if (spots) for (const [x, y, r] of [[-24.5, 17.4, 11], [32, 27, 13]] as const) { const [px, py] = pen.eye.at(x, y, 0); spots.push({ key: "tailnet", part: "tailnet", x: px, y: py, r: r * pen.eye.scale }); }
}

// ---- my PC ----

export const pc = { x: 33, y: 49, w: 31, d: 14.5, h: 30 };
const tower = rounded(pc.w, pc.d, 1.3), white = "#e9ecf0", dark = "#17191e";
export function workstation(pen: Pen, z: number, spots: Spot[] | null) {
  const { eye } = pen, { x, y, w, d, h } = pc, front = eye.cos > 0, left = eye.sin < 0;
  pen.shadeOf(tower, x, y, z, h * 0.45, "rgba(12,13,16,.08)");
  pen.slab(tower, x, y, z, h, white, { soft: true, top: "#f7f8fa" });
  // The long side is glass, so one can see what's in it.
  if (Math.abs(eye.cos) > 0.12) pen.against([x, y + (front ? d / 2 : -d / 2), z], "x", (c) => {
    const s = front ? 1 : -1;
    c.scale(s, 1);
    if (!front) { c.strokeStyle = "rgba(12,13,16,.4)"; c.lineWidth = 0.25; c.strokeRect(-w / 2 + 2, -h + 2, w - 4, h - 4); return; }
    c.beginPath(); c.roundRect(-w / 2 + 1.7, -h + 1.7, w - 3.4, h - 3.6, 0.9); c.fillStyle = dark; c.fill();
    c.save(); c.clip();
    // The board, the power supply below, the memory, and the cooler on the chip
    c.fillStyle = "#24303a"; c.fillRect(-6.5, -h + 3.4, 17.6, 17.8);
    c.fillStyle = "#2c2f36"; c.fillRect(-w / 2, -8.2, w, 9);
    c.fillStyle = "#c9ced6"; for (let i = 0; i < 4; i++) c.fillRect(6 + i * 1.25, -h + 4.6, 0.7, 7.4);
    c.beginPath(); c.arc(0.6, -h + 8.6, 4.1, 0, Math.PI * 2); c.fillStyle = "#3a3f48"; c.fill();
    // The graphics card
    c.fillStyle = "#4a505b"; c.beginPath(); c.roundRect(-8.4, -h + 14.2, 19.6, 4.6, 0.6); c.fill();
    c.strokeStyle = "#8d94a0"; c.lineWidth = 0.3; for (const px of [-3.8, 1.6, 7]) { c.beginPath(); c.arc(px, -h + 16.5, 1.75, 0, Math.PI * 2); c.stroke(); }
    c.strokeStyle = "#aab1bc"; c.lineWidth = 0.34; c.beginPath();
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; c.moveTo(0.6 + Math.cos(a) * 1.3, -h + 8.6 + Math.sin(a) * 1.3); c.lineTo(0.6 + Math.cos(a + 0.55) * 3.5, -h + 8.6 + Math.sin(a + 0.55) * 3.5); }
    c.stroke();
    // Light on the glass
    c.fillStyle = "rgba(255,255,255,.1)"; c.beginPath(); c.moveTo(-10, -h); c.lineTo(-3, -h); c.lineTo(-11, 0); c.lineTo(-18, 0); c.fill();
    c.restore();
    c.beginPath(); c.roundRect(-w / 2 + 1.7, -h + 1.7, w - 3.4, h - 3.6, 0.9); c.strokeStyle = ink; c.lineWidth = 0.28; c.stroke();
  });
  // Its narrow side has two fans.
  if (Math.abs(eye.sin) > 0.12) pen.against([x + (left ? -w / 2 : w / 2), y, z], "y", (c) => {
    c.strokeStyle = "rgba(12,13,16,.6)"; c.lineWidth = 0.26;
    for (const up of [9.2, 20.4]) for (const r of [4.5, 3.1, 1.2]) { c.beginPath(); c.arc(0, -up, r, 0, Math.PI * 2); c.stroke(); }
  });
  pen.write("My PC", [x, y + 3.1, z + h], 4);
  if (spots) { const [px, py] = eye.at(x, y, z + h / 2); spots.push({ key: "pc", part: "pc", x: px, y: py, r: 17 * eye.scale }); }
}

// ---- my phone ----

export const phone = { x: 2.6, y: 17.7, w: 15.2, d: 7.4, thick: 0.9 };
const case_ = rounded(phone.w, phone.d, 1.3), glass = rounded(phone.w - 0.9, phone.d - 0.9, 0.9);

export function mobile(pen: Pen, z: number, spots: Spot[] | null) {
  const { x, y, thick } = phone;
  pen.slab(case_, x, y, z, thick, "#3a3e46", { soft: true });
  pen.shape(glass.map(([px, py]): Place => [x + px, y + py, z + thick]), "#17191e", null);
  pen.write("My phone", [x, y, z + thick], 2.6, { color: paper });
  if (spots) { const [px, py] = pen.eye.at(x, y, z + thick); spots.push({ key: "phone", part: "phone", x: px, y: py, r: 8 * pen.eye.scale }); }
}
