import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { edgeOf, fewer, sides } from "./logos.ts";
import type { Point } from "./space.ts";

const folder = new URL("../art/logos/", import.meta.url);
const all = readdirSync(folder).filter((f) => f.endsWith(".svg")).map((file) => ({ file, edge: edgeOf(/<path d="([^"]+)"/.exec(readFileSync(new URL(file, folder), "utf8"))![1]!) }));
const area = (edge: Point[]) => edge.reduce((sum, [x, y], i) => { const [nx, ny] = edge[(i + 1) % edge.length]!; return sum + (x * ny - nx * y) / 2; }, 0);

test("reads an edge from one corner to the next", () => {
  assert.deepEqual(edgeOf("M-1 2l3 0.5-1-.5z"), [[-1, 2], [2, 2.5], [1, 2]]);
});

test("each logo goes around the same way, on the same grid", () => {
  assert.ok(all.length > 25);
  for (const { file, edge } of all) {
    assert.ok(area(edge) > 90, `${file} goes around the wrong way, or it's tiny`);
    assert.ok(edge.length < 140, `${file} has ${edge.length} corners`);
    for (const [x, y] of edge) assert.ok(Math.abs(x) <= 14 && Math.abs(y) <= 14, `${file} is too big`);
  }
});

test("a small logo has fewer corners, and still looks the same", () => {
  for (const { file, edge } of all) {
    const few = fewer(edge);
    assert.ok(few.length >= 3 && few.length <= edge.length, file);
    assert.ok(Math.abs(area(few) / area(edge) - 1) < 0.05, `${file} lost ${area(edge) - area(few)}`);
  }
  assert.deepEqual(fewer([[0, 0], [5, 0.1], [10, 0], [10, 10], [0, 10]]), [[0, 0], [10, 0], [10, 10], [0, 10]]);
});

test("only the walls in front can be seen", () => {
  // A square has one of them, which goes from the lower right corner to the lower left one.
  const [front, ...others] = sides([[-5, -5], [5, -5], [5, 5], [-5, 5]]);
  assert.deepEqual([front!.from, front!.to, others.length], [2, 3, 0]);
  // An arch has another one, farther back.
  const arch = sides([[-6, -5], [6, -5], [6, 5], [3, 5], [3, 0], [-3, 0], [-3, 5], [-6, 5]]);
  assert.deepEqual(arch.map((s) => s.from), [4, 2, 6]);
});
