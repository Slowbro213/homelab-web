import assert from "node:assert/strict";
import { test } from "node:test";
import type { Pod } from "../live/protocol.ts";
import { arrange, empty, grid, height, type Crowd } from "./arrange.ts";

const pod = (name: string, on: string, memory: number | null = 50, state: Pod["state"] = "on"): Pod => ({ name, on, state, restarts: 0, since: null, cpu: 1, memory });
const many = (n: number, on: string) => Array.from({ length: n }, (_, i) => pod(`${on}-${i}`, on, i * 7));
const own = (...crowds: Crowd[]) => arrange([{ id: "a", crowds }]).get("a")!;

test("nobody stands on somebody else, or next to the room", () => {
  const room = { x: -20, y: -2.6, w: 33, d: 20.4 };
  for (const n of [1, 2, 5, 17, 40, 95, 160]) {
    const seats = grid(n, 5.2, room);
    assert.equal(seats.length, n);
    for (const [i, a] of seats.entries()) {
      assert.ok(Math.abs(a.x - room.x) + a.w / 2 < room.w / 2 && Math.abs(a.y - room.y) + a.w / 2 < room.d / 2, `${n}: ${i} hangs over the edge`);
      for (const b of seats.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) > (a.w + b.w) / 2 - 1e-9 || Math.abs(a.y - b.y) > (a.w + b.w) / 2 - 1e-9, `${n}: two stand in the same place`);
    }
  }
});

test("in the town, each laptop has its half, and what sleeps is on neither", () => {
  const blocks = own({ part: "db", pods: [...many(9, "cachyos"), ...many(4, "tux")], asleep: ["graph", "neo4j"] });
  assert.equal(blocks.length, 15);
  const edge = (round: boolean) => blocks.filter((b) => b.there && b.round === round).map(({ town: { x, w } }) => round ? x + w / 2 : x - w / 2);
  for (const { there, round, town: { x, w } } of blocks) if (!there) assert.ok(x - w / 2 > Math.max(...edge(true)) && x + w / 2 < Math.min(...edge(false)));
    else assert.equal(round, x < 0);
});

test("in the town, everyone has a place of their own", () => {
  const all = arrange([{ id: "a", crowds: [{ part: "x", pods: many(30, "cachyos"), asleep: [] }] }, { id: "b", crowds: [{ part: "y", pods: many(33, "cachyos").map((p) => ({ ...p, name: `b${p.name}` })), asleep: ["z"] }] }]);
  const places = [...all.values()].flat().map((b) => `${b.town.x.toFixed(2)} ${b.town.y.toFixed(2)}`);
  assert.equal(new Set(places).size, 64);
});

test("whoever is leaving has no place any more", () => {
  assert.deepEqual(own({ part: "x", pods: [pod("one", "tux"), pod("two", "tux", 5, "stopping")], asleep: [] }).map((b) => b.key), ["one"]);
});

test("the logo stands for the program that it belongs to, or else for the biggest one", () => {
  const pods = [pod("gitea-public-readonly-proxy-7c9d8b6f54-bbbbb", "tux", 20), pod("gitea-6d5f7c8b9d-ccccc", "cachyos", 10), pod("gitea-public-readonly-proxy-7c9d8b6f54-ddddd", "cachyos", 30)];
  const logos = (crowd: Partial<Crowd>) => own({ part: "gitea", pods, asleep: [], logo: "gitea", ...crowd }).toSorted((a, b) => a.key.slice(-5) < b.key.slice(-5) ? -1 : 1).map((b) => b.logo);
  assert.deepEqual(logos({ face: "gitea" }), ["", "gitea", ""]);
  // The proxy needs the most memory. It has two copies, and both of them look the same.
  assert.deepEqual(logos({}), ["gitea", "", "gitea"]);
  assert.deepEqual(logos({ face: "gitea", signs: { "gitea-public-readonly-proxy": "whoami" } }), ["whoami", "gitea", "whoami"]);
});

test("the logo has the same place, whoever needs more memory", () => {
  const at = (a: number, b: number) => { const { x, y } = own({ part: "tunnel", pods: [pod("cloudflared-1", "cachyos", a), pod("cloudflared-2", "tux", b)], asleep: [], logo: "cloudflare", face: "cloudflared" })[0]!.own; return [x, y]; };
  assert.deepEqual(at(20, 30), at(30, 20));
});

test("an app that sleeps keeps its place, and its logo", () => {
  const blocks = own({ part: "chess", pods: [pod("http-wake-5f6b7c8d9-bbbbb", "tux")], asleep: ["chess"], logo: "pawn", face: "chess" });
  assert.deepEqual(blocks.map(({ key, there, logo }) => [key, there, logo]), [["asleep-chess-chess", false, "pawn"], ["http-wake-5f6b7c8d9-bbbbb", true, ""]]);
});

test("more memory is higher, and nobody is invisible", () => {
  assert.ok(height(0) > 0.5 && height(20) < height(300) && height(300) < height(1000) && height(50_000) < 13);
  assert.ok(height(null) > height(0));
  assert.equal(own({ part: "postgres", pods: [pod("a-1", "tux", 900)], asleep: [] })[0]!.own.h, height(900));
});

test("without news there are only empty places, and one logo for each part", () => {
  const blocks = empty([{ id: "in", parts: [{ id: "tunnel", usual: 2, logo: "cloudflare" }, { id: "traefik", usual: 3, logo: "traefik" }] }]).get("in")!;
  assert.deepEqual(blocks.map((b) => [b.part, b.there, b.logo]), [["tunnel", false, "cloudflare"], ["tunnel", false, ""], ["traefik", false, "traefik"], ["traefik", false, ""], ["traefik", false, ""]]);
});
