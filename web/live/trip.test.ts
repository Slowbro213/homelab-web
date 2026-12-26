import assert from "node:assert/strict";
import { test } from "node:test";
import { airport, middle, story } from "./trip.ts";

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
  assert.equal(story(trip), "It's 59 ms to my home and back. 18 ms of it goes to Cloudflare, whose building near you is called MXP, like the airport, and 41 ms from there to one of the laptops. That's the middle of 5 tries.");
  assert.equal(story({ ...trip, near: null }), "It's 59 ms to my home and back. That's the middle of 5 tries.");
  assert.equal(story({ ...trip, near: 80 }), "It's 59 ms to my home and back. That's the middle of 5 tries.");
  assert.equal(story({ ...trip, all: null }), "Cloudflare answered from MXP, but nobody at my home did.");
  assert.equal(story({ ...trip, near: null, all: null }), "Nobody answered.");
});
