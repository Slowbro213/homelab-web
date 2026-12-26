import assert from "node:assert/strict";
import { test } from "node:test";
import type { Block } from "./arrange.ts";
import { place, Seats, settle, side } from "./glovebox.ts";
import { layers, passing, scenes, toward } from "./scenes.ts";
import { Camera } from "./space.ts";

const programs = ["keyhole", "lookout", "glove"], seat = { x: 0, y: 0, w: 1, h: 1 };
const block = (name: string, round: boolean, there = true): Block => ({ key: `${name}-1`, part: "keyhole", tone: 0, round, there, logo: "", own: seat, town: seat });
const settled = (...blocks: Block[]) => { settle(blocks, new Seats()); return blocks; };

test("the drawing looks at whichever laptop keyhole's programs run on", () => {
  assert.equal(side(settled(...programs.map((p) => block(p, true)))), -1);
  assert.equal(side(settled(...programs.map((p) => block(p, false)))), 1);
  assert.equal(side(settled(block("keyhole", true), block("glove", false))), 0);
  assert.equal(side([]), -1);
  // Nobody knows where they are, so there are empty places where the drawing looks anyway.
  const empty = settled(...["keyhole-0", "keyhole-1", "keyhole-2"].map((key) => ({ ...block("", false, false), key })));
  assert.equal(side(empty), -1);
  assert.equal(new Set(empty.map((b) => `${b.own.x} ${b.own.y}`)).size, 3);
});

test("keyhole's programs are in the picture, wherever they run", () => {
  for (const [where, homes] of [[-1, ["cachyos"]], [1, ["tux"]], [0, ["cachyos", "tux"]]] as const) for (const name of ["you", "pull"]) {
    const { view, at } = toward(name, where), camera = new Camera();
    camera.point(view, 0, 0, 100, 100);
    for (const home of homes) for (const program of programs) {
      const it = place(program, home)!, [x, y] = camera.at(it.x, it.y, at.you!.z);
      assert.ok(Math.min(x, y) > 5 && Math.max(x, y) < 95, `${program} on ${home} is at ${x.toFixed()}, ${y.toFixed()} in ${name}`);
    }
  }
  assert.equal(toward("log", 1), scenes.log);
});

test("a request only passes the layers on its way, and there's room between them", () => {
  const { at } = passing(["keep", "visit", "in"]), high = (id: string) => at[id]!.z;
  assert.deepEqual(layers.filter((id) => (at[id]?.see ?? 0) > 0), ["keep", "visit", "in"]);
  assert.ok(high("keep") + 15 < high("visit") && high("visit") + 15 < high("in") && high("in") + 15 < high("cloud"));
  // The glass box is higher than anything that stands on the other sheets.
  const box = passing(["you", "in"]).at;
  assert.ok(box.in!.z - box.you!.z > 20);
});
