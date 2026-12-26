import assert from "node:assert/strict";
import { test } from "node:test";
import { curve, flow, hours, nearest } from "./chart.ts";

test("a curve has gaps where nobody measured", () => {
  const x = (i: number) => i * 10, y = (v: number) => 100 - v;
  assert.equal(curve([1, 2, null, 3, null, null, 4.06, 5], x, y), "M0 99L10 98M30 97h0M60 95.9L70 95");
  assert.equal(curve([null, null], x, y), "");
});

test("the cursor stays on the paper", () => {
  assert.deepEqual([-50, 20, 119, 121, 900].map((at) => nearest(at, 20, 220, 97)), [0, 0, 48, 48, 96]);
});

test("full hours are those of Tirana, also when the clocks change", () => {
  const day = hours(Date.UTC(2026, 11, 25, 10, 15) / 1000, 900, 97, "Europe/Tirane");
  assert.deepEqual(day[0], { at: 3, hour: 12 });
  assert.equal(day.length, 24);
  assert.deepEqual(hours(Date.UTC(2026, 9, 24, 22, 0) / 1000, 900, 20, "Europe/Tirane").map((h) => h.hour), [0, 1, 2, 2, 3]);
});

test("traffic", () => assert.deepEqual([0, 512, 29_240, 474_949, 1_250_000].map(flow), ["0 bytes", "512 bytes", "29 KB", "475 KB", "1.3 MB"]));
