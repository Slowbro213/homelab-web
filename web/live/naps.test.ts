import assert from "node:assert/strict";
import { test } from "node:test";
import { count, line, nap } from "./naps.ts";
import type { Part, Pod } from "./protocol.ts";

const pod = (name: string, state: Pod["state"] = "on"): Pod => ({ name, on: "tux", state, restarts: 0, since: 1000, cpu: 1, memory: 10 });
const parts: Part[] = [
  { name: "chess", pods: [pod("http-wake-78fc5c7584-2cjx4")], asleep: ["chess"] },
  { name: "website", pods: [pod("website-775d474b5c-lcssk"), pod("website-775d474b5c-tz5h7", "stopping"), pod("http-wake-865d4f8bfc-zvc8d")], asleep: [] },
  { name: "dedup", pods: [pod("neo4j-0", "starting")], asleep: ["pipeline"] },
];

test("knows who's asleep, and isn't fooled by the program that wakes it", () => {
  assert.equal(nap(parts, "chess", "chess").state, "asleep");
  assert.deepEqual([nap(parts, "website", "website").state, nap(parts, "website", "website").pods.length], ["on", 1]);
  assert.equal(nap(parts, "dedup", "neo4j").state, "starting");
  assert.equal(nap(parts, "dedup", "graph").state, "unknown");
  assert.equal(nap(null, "chess", "chess").state, "unknown");
});

test("counts only what it knows", () => {
  const asleep = nap(parts, "chess", "chess"), awake = nap(parts, "website", "website"), unknown = nap(parts, "dedup", "graph");
  assert.equal(count([asleep, asleep, awake]), "2 of these 3 are asleep right now.");
  assert.equal(count([asleep, awake]), "1 of these 2 is asleep right now.");
  assert.equal(count([awake, awake]), "None of these 2 is asleep right now.");
  assert.equal(count([asleep, awake, unknown]), "1 of these 3 is asleep right now. About one, nobody can say.");
  assert.equal(count([asleep, asleep, unknown, unknown]), "2 of these 4 are asleep right now. About 2, nobody can say.");
  assert.equal(count([unknown, unknown]), "");
});

test("says how it went", () => {
  const asleep = nap(parts, "chess", "chess"), awake = nap(parts, "website", "website");
  assert.equal(line(asleep, null, 0), "Asleep");
  assert.equal(line(asleep, { from: 1000, took: null, failed: false }, 4240), "Waking up, 3.2 s");
  assert.match(line(asleep, { from: 0, took: 6440, failed: false }, 9000), /^Awake\. It took 6\.4 s/);
  assert.match(line(asleep, { from: 0, took: null, failed: true }, 9000), /didn't wake up/);
  assert.equal(line(awake, { from: 0, took: null, failed: true }, 1_720_000), "Awake for 12 minutes");
  assert.equal(line(nap(null, "a", "b"), null, 0), "");
});
