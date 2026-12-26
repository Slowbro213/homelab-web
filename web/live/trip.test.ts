import assert from "node:assert/strict";
import { test } from "node:test";
import { airport, middle, slower, story, took } from "./trip.ts";

test("one slow answer doesn't count", () => {
  assert.equal(middle([12, 900, 11, 13, 12]), 12);
  assert.equal(middle([10, 20]), 15);
});

test("reads the airport, and nothing else", () => {
  assert.equal(airport("fl=1\nip=192.0.2.1\ncolo=MXP\nloc=AL\n"), "MXP");
  assert.equal(airport("<html>colo=<b>"), "");
});

test("only says what was measured", () => {
  const trip = { colo: "MXP", near: 18.2, all: 59.4, lamp: "xh2bd", on: "tux" };
  assert.equal(story(trip), "It's 59 ms to my home and back. 18 ms of it goes to Cloudflare, whose building near you is called MXP, like the airport, and 41 ms from there to one of the laptops. That's the median of 5 tries.");
  assert.equal(story({ ...trip, near: null }), "It's 59 ms to my home and back. That's the median of 5 tries.");
  assert.equal(story({ ...trip, near: 80 }), "It's 59 ms to my home and back. That's the median of 5 tries.");
  assert.equal(story({ ...trip, all: null }), "Cloudflare answered from MXP, but my home didn't.");
  assert.equal(story({ ...trip, near: null, all: null }), "There was no answer.");
});

test("says how long something took like a person would", () => {
  assert.deepEqual([0.2, 59.4, 999, 1000, 9040].map(took), ["1 ms", "59 ms", "999 ms", "1.0 s", "9.0 s"]);
});

test("nobody needs to know precisely how much slower the drawing was", () => {
  assert.equal(slower(17_300, 59.4), "The drawing took about 290 times as long.");
  assert.equal(slower(17_300, 2.1), "The drawing took about 8,200 times as long.");
  assert.equal(slower(21_000, 900), "The drawing took about 23 times as long.");
  // If it was slow itself, there's nothing to say.
  assert.equal(slower(26_000, 9000), "");
});
