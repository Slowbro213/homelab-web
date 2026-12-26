import assert from "node:assert/strict";
import { test } from "node:test";
import type { Run } from "./protocol.ts";
import { Runs } from "./runs.ts";
import { Tape } from "./tape.ts";

const run = (id: number, ms: number, done: boolean, steps: number): Run => ({ id, what: "one", at: 0, ms, done, steps: Array.from({ length: steps }, (_, i) => ({ ms: i, what: "made", lamp: `l${i}` })) });

function start() {
  const tape = new Tape(), runs = new Runs(tape), told: string[] = [];
  runs.follow({ begin: (r) => told.push(`begin ${r.id}`), step: (s) => told.push(s.lamp!), end: (r, { asked, missed }) => told.push(`end ${r.id} ${asked} ${missed}`) });
  return { tape, runs, told };
}

test("a run is told step by step, and ends with the first answer after it", () => {
  const { tape, runs, told } = start();
  runs.hear(null, 0);
  runs.hear(run(7, 100, false, 1), 1000);
  runs.hear(run(7, 300, false, 3), 1200);
  assert.deepEqual(told, ["begin 7", "l0", "l1", "l2"]);
  assert.equal(runs.open, true);
  for (const [at, lamp] of [[950, "x"], [1250, null], [2500, null], [3100, "l2"]] as const) tape.answer(at, lamp, 5);
  runs.hear(run(7, 2000, true, 3), 3000);
  // This one was asked before all was well.
  runs.answered(2990, 3050);
  assert.equal(runs.open, true);
  runs.answered(3100, 3110);
  runs.answered(3200, 3210);
  assert.deepEqual(told.slice(4), ["end 7 4 2"]);
  assert.equal(runs.open, false);
});

test("nobody waits for an answer forever", () => {
  const { runs, told } = start();
  runs.hear(run(1, 100, false, 0), 0);
  runs.hear(run(1, 200, true, 0), 200);
  runs.giveUp(5000, 6000);
  assert.equal(runs.open, true);
  runs.giveUp(6300, 6000);
  assert.deepEqual(told, ["begin 1", "end 1 0 0"]);
});

test("what was over before anybody looked isn't told, and what goes on is", () => {
  const late = start();
  late.runs.hear(run(3, 900, true, 4), 0);
  late.runs.hear(run(3, 900, true, 4), 100);
  assert.deepEqual(late.told, []);
  late.runs.hear(run(4, 1, true, 1), 200);
  assert.deepEqual(late.told, ["begin 4", "l0"]);
  const during = start();
  during.runs.hear(run(3, 900, false, 1), 0);
  assert.deepEqual(during.told, ["begin 3", "l0"]);
});
