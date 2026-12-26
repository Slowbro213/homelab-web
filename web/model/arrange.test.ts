import assert from "node:assert/strict";
import { test } from "node:test";
import type { Pod } from "../live/protocol.ts";
import { arrange, empty, grid, height, sheet } from "./arrange.ts";

const pod = (name: string, on: string, memory: number | null = 50, state: Pod["state"] = "on"): Pod => ({ name, on, state, restarts: 0, since: null, cpu: 1, memory });
const many = (n: number, on: string) => Array.from({ length: n }, (_, i) => pod(`${on}-${i}`, on, i * 7));

test("nobody stands on somebody else, or next to the sheet", () => {
  for (const n of [1, 2, 5, 17, 40, 95, 160]) {
    const seats = grid(n, -21, 6.3);
    assert.equal(seats.length, n);
    for (const [i, a] of seats.entries()) {
      assert.ok(Math.abs(a.x) + a.w / 2 < sheet.w / 2 && Math.abs(a.y) + a.w / 2 < sheet.d / 2, `${n}: ${i} hangs over the edge`);
      for (const b of seats.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) > (a.w + b.w) / 2 - 1e-9 || Math.abs(a.y - b.y) > (a.w + b.w) / 2 - 1e-9, `${n}: two stand in the same place`);
    }
  }
});

test("each laptop has its half, and what sleeps is on neither", () => {
  const blocks = arrange([{ id: "keep", crowds: [{ part: "db", pods: [...many(9, "cachyos"), ...many(4, "tux")], asleep: ["graph", "neo4j"] }] }]).get("keep")!;
  assert.equal(blocks.length, 15);
  for (const b of blocks) for (const seat of [b.own, b.town]) {
    if (!b.there) assert.equal(seat.x, 0);
    else if (b.round) assert.ok(seat.x + seat.w / 2 < 0); else assert.ok(seat.x - seat.w / 2 > 0);
  }
});

test("whoever is leaving has no place any more", () => {
  const blocks = arrange([{ id: "a", crowds: [{ part: "x", pods: [pod("one", "tux"), pod("two", "tux", 5, "stopping")], asleep: [] }] }]).get("a")!;
  assert.deepEqual(blocks.map((b) => b.key), ["one"]);
});

test("some have a place of their own, and nobody else loses theirs", () => {
  const crowds = [{ part: "x", pods: many(12, "cachyos"), asleep: [] }, { part: "tunnel", pods: [pod("t1", "cachyos", 1), pod("t2", "cachyos", 900)], asleep: [], near: [-22, 3] as [number, number] }];
  const blocks = arrange([{ id: "in", crowds }]).get("in")!, far = (b: (typeof blocks)[number]) => Math.hypot(b.own.x + 22, b.own.y - 3);
  assert.deepEqual(blocks.toSorted((a, b) => far(a) - far(b)).slice(0, 2).map((b) => b.part), ["tunnel", "tunnel"]);
  assert.equal(new Set(blocks.map((b) => `${b.own.x.toFixed(2)} ${b.own.y.toFixed(2)}`)).size, 14);
  // Who moves takes their height along.
  assert.equal(blocks.find((b) => b.key === "t2")!.own.h, height(900));
});

test("in the town, everyone has a place of their own", () => {
  const all = arrange([{ id: "a", crowds: [{ part: "x", pods: many(30, "cachyos"), asleep: [] }] }, { id: "b", crowds: [{ part: "y", pods: many(33, "cachyos").map((p) => ({ ...p, name: `b${p.name}` })), asleep: [] }] }]);
  const places = [...all.values()].flat().map((b) => `${b.town.x.toFixed(2)} ${b.town.y.toFixed(2)}`);
  assert.equal(new Set(places).size, 63);
});

test("more memory is higher, and nobody is invisible", () => {
  assert.ok(height(0) > 0.5 && height(20) < height(300) && height(300) < height(1000) && height(50_000) < 13);
  assert.ok(height(null) > height(0));
});

test("without news there are only empty places", () => {
  const blocks = empty([{ id: "in", parts: [{ id: "tunnel", usual: 2 }, { id: "traefik", usual: 3 }] }]).get("in")!;
  assert.deepEqual(blocks.map((b) => [b.part, b.there]), [["tunnel", false], ["tunnel", false], ["traefik", false], ["traefik", false], ["traefik", false]]);
});
