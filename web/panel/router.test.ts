import assert from "node:assert/strict";
import { test } from "node:test";
import { draw, Wall, type Block, type Way } from "./router.ts";

const inside = (b: Block, x: number, y: number) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;
const touches = (b: Block, { x, y }: { x: number; y: number }) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h && !inside(b, x, y);

/** Every point of a way, a quarter of a tile apart. */
function* points(way: Way) {
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1]!, b = way[i]!;
    assert.ok(a.x === b.x || a.y === b.y, "lines are straight");
    const steps = Math.max(1, 4 * (Math.abs(a.x - b.x) + Math.abs(a.y - b.y)));
    for (let s = 0; s <= steps; s++) yield { x: a.x + (b.x - a.x) * s / steps, y: a.y + (b.y - a.y) * s / steps };
  }
}

test("a straight line, and one around something", () => {
  const a = { x: 0, y: 0, w: 2, h: 2 }, b = { x: 6, y: 0, w: 2, h: 2 };
  const [way] = new Wall(8, 4, [a, b]).connect(a, [b]);
  assert.deepEqual(way!.map((p) => p.x), [2, 6]);
  const block = { x: 4, y: 0, w: 1, h: 2 };
  const [around] = new Wall(8, 4, [a, b, block]).connect(a, [b]);
  assert.ok(around!.length > 2);
  for (const p of points(around!)) assert.ok(!inside(block, p.x, p.y));
});

test("no way is no way", () => {
  const a = { x: 0, y: 0, w: 1, h: 1 }, b = { x: 4, y: 0, w: 1, h: 1 }, wall = { x: 2, y: 0, w: 1, h: 3 };
  assert.deepEqual(new Wall(5, 3, [a, b, wall]).connect(a, [b]), [null]);
  assert.deepEqual(new Wall(5, 3, [a, b]).connect(a, []), []);
});

test("on a full wall, everybody gets a line, and none runs through a block", () => {
  // The same arithmetic every time, but it looks like chance.
  let seed = 7;
  const chance = (n: number) => (seed = seed * 48271 % 2147483647) % n;
  for (let round = 0; round < 40; round++) {
    const blocks: Block[] = [];
    for (let row = 0; row < 6; row++) for (let column = 0; column < 4; column++) if (chance(5)) blocks.push({ x: 1 + column * 8, y: 1 + row * 4, w: 6, h: 2 + chance(2) });
    const [from, ...to] = blocks;
    const wall = new Wall(33, 26, blocks);
    for (const net of [to.filter(() => chance(2)), to.filter(() => chance(4) === 0)]) {
      const ways = wall.connect(from!, net);
      const drawn: { x: number; y: number }[] = [];
      let begun = 0;
      assert.equal(ways.length, net.length);
      for (const [i, way] of ways.entries()) {
        assert.ok(way, "there's always a way here");
        assert.ok(touches(net[i]!, way.at(-1)!), "it ends at its block");
        if (touches(from!, way[0]!)) begun++;
        for (const p of points(way)) for (const b of blocks) assert.ok(!inside(b, p.x, p.y), "it doesn't run through a block");
        drawn.push(...points(way));
      }
      assert.ok(net.length === 0 || begun >= 1);
      for (const way of ways) if (!touches(from!, way![0]!)) assert.ok(drawn.some((p) => p.x === way![0]!.x && p.y === way![0]!.y), "it begins at another line");
    }
  }
});

test("corners are round, and as small as they have to be", () => {
  assert.equal(draw([{ x: 0, y: 0 }, { x: 2, y: 0 }], 24, 8), "M0 0L48 0");
  assert.equal(draw([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 0.5 }], 24, 8), "M0 0L40 0Q48 0 48 6L48 12");
});
