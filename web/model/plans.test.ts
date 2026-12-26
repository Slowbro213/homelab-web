import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { arrange, empty, type Block } from "./arrange.ts";
import { plans } from "./plans.ts";

// How many pods each part usually has, and where it is
const parts = [...readFileSync(new URL("../../content/parts.yaml", import.meta.url), "utf8").matchAll(/^  - id: (.+)\n((?:    .*\n)+)/gm)].map(([, id, rest]) => {
  const field = (name: string) => new RegExp(`^    ${name}: (.+)$`, "m").exec(rest!)?.[1] ?? "";
  return { id: id!, zone: field("zone"), usual: Number(field("usual")) };
}).filter((p) => p.zone && p.zone !== "you" && p.id !== "falco");
const crowded = (more: (usual: number) => number) => {
  const zones = [...new Set(parts.map((p) => p.zone))];
  return arrange(zones.map((id) => ({
    id, crowds: parts.filter((p) => p.zone === id).map((p) => ({
      part: p.id, logo: "x", asleep: [],
      pods: Array.from({ length: more(p.usual) }, (_, i) => ({ name: `${p.id}-${i}`, on: i % 3 ? "cachyos" : "tux", state: "on" as const, restarts: 0, since: null, cpu: 1, memory: 40 })),
    })),
  })));
};
const apart = (a: Block, b: Block) => Math.hypot(a.own.x - b.own.x, a.own.y - b.own.y);

test("each part of the cluster has a place on its sheet, except for one", () => {
  assert.ok(parts.length > 25);
  assert.deepEqual(Object.keys(plans).toSorted(), parts.map((p) => p.id).toSorted());
  assert.deepEqual(empty([{ id: "watch", parts: [{ id: "falco", usual: 2, logo: "falco" }, { id: "loki", usual: 1, logo: "loki" }] }]).get("watch")!.map((b) => b.key), ["loki-0"]);
});

test("nobody stands on somebody else, even if there are more than usual", () => {
  for (const [what, more] of [["usually", (n: number) => n], ["with some more", (n: number) => n + 2], ["with twice as many", (n: number) => n * 2]] as const) {
    for (const [zone, blocks] of crowded(more)) for (const [i, a] of blocks.entries()) {
      assert.ok(a.own.w > 0.6, `${what}, ${a.key} is too small to be seen`);
      for (const b of blocks.slice(i + 1)) assert.ok(apart(a, b) > (a.own.w + b.own.w) / 2 * 0.92, `${what}, ${a.key} and ${b.key} stand on each other in ${zone}`);
    }
  }
});

test("everybody is on a sheet", () => {
  for (const blocks of crowded((n) => n * 2).values()) for (const { key, own: { x, y, w } } of blocks) assert.ok(Math.abs(x) + w / 2 < 46 && Math.abs(y) + w / 2 < 16, `${key} is at ${x}, ${y}`);
});
