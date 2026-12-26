import assert from "node:assert/strict";
import { test } from "node:test";
import type { Lamp } from "../live/protocol.ts";
import { box, lamp as size, Seats } from "./glovebox.ts";

const lamp = (id: string, on = "tux", state: Lamp["state"] = "on"): Lamp => ({ id, state, on, version: "1" });
const seen = (seats: Seats) => seats.all.map((s) => `${s.lamp.id}${s.gone ? "-" : ""} ${s.x} ${s.y}`);

test("whoever stands somewhere stays there", () => {
  const seats = new Seats();
  seats.place([lamp("a"), lamp("b"), lamp("c", "cachyos")], 0);
  const [a, b, c] = seen(seats);
  assert.equal(new Set([a, b, c].map((s) => s!.slice(2))).size, 3);
  assert.ok(seats.all.every((s) => s.home === "cachyos" ? s.x < 0 : s.x > 0));
  // B leaves, and D comes while it's still there to be seen.
  seats.place([lamp("a"), lamp("c", "cachyos"), lamp("d")], 1000);
  assert.deepEqual(seats.all.map((s) => [s.lamp.id, s.gone]), [["a", false], ["b", true], ["c", false], ["d", false]]);
  assert.equal(seen(seats)[0], a);
  assert.equal(seats.clear(1500), false);
  assert.equal(seats.clear(2000), true);
  assert.equal(seats.clear(2001), false);
  // The next one may have B's place.
  seats.place([lamp("a"), lamp("c", "cachyos"), lamp("d"), lamp("e")], 3000);
  assert.equal(seen(seats).find((s) => s.startsWith("e"))!.slice(2), b!.slice(2));
});

test("without a laptop there's no place yet, and without news there's nobody", () => {
  const seats = new Seats();
  seats.place([lamp("a", "", "waiting")], 0);
  assert.equal(seats.all.length, 0);
  seats.place([lamp("a", "tux", "starting")], 10);
  assert.equal(seats.all.length, 1);
  seats.place(null, 20);
  assert.equal(seats.all.length, 0);
});

test("the usual three, and the two that Git doesn't know about, fit into the box", () => {
  const seats = new Seats();
  seats.place(["a", "b", "c", "d"].flatMap((id) => [lamp(id), lamp(`${id}2`, "cachyos")]), 0);
  for (const { x, y } of seats.all) assert.ok(Math.abs(x) + size.w / 2 < box.w / 2 && Math.abs(y - box.y) + size.w / 2 < box.d / 2, `${x} ${y}`);
  assert.equal(new Set(seats.all.map((s) => `${s.x} ${s.y}`)).size, 8);
});
