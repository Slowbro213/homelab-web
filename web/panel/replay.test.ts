import assert from "node:assert/strict";
import { test } from "node:test";
import { experiments, type Experiment } from "./protocol.ts";
import recordings from "./recordings.json" with { type: "json" };
import { after, boxAt, type Recording } from "./replay.ts";
import { recorded, report, story } from "./words.ts";

const runs = recordings as unknown as Record<Experiment, Recording>;
const lit = (recording: Recording, ms: number) => boxAt(recording, ms, -1).lamps.filter((l) => l.state === "on").length;

test("there's a recording of every experiment, and all is well at both ends of it", () => {
  assert.deepEqual(Object.keys(runs), [...experiments]);
  for (const what of experiments) {
    const recording = runs[what], before = boxAt(recording, -1, -1), end = boxAt(recording, recording.run.ms, -7);
    assert.equal(recording.run.what, what);
    assert.equal(before.run, null);
    assert.deepEqual([before.lamps.length, lit(recording, -1), before.wanted], [3, 3, 3], what);
    assert.deepEqual([end.lamps.length, lit(recording, recording.run.ms), end.wanted], [3, 3, 3], what);
    assert.deepEqual([end.run!.id, end.run!.done, end.run!.ms, end.run!.steps.length], [-7, true, recording.run.ms, recording.run.steps.length]);
    assert.equal(boxAt(recording, recording.run.ms - 1, -1).run!.done, false);
  }
});

test("only lamps that were there have answered", () => {
  for (const { lamps, run, answers } of Object.values(runs)) {
    const known = new Set([...lamps.map((l) => l.id), ...run.steps.map((s) => s.lamp)]);
    assert.deepEqual(answers.filter(([, lamp]) => lamp !== null && !known.has(lamp)), []);
    assert.ok(answers.some(([ms, lamp]) => ms > run.ms && lamp), "somebody answers after the end");
    assert.deepEqual(answers, answers.toSorted((a, b) => a[0] - b[0]));
  }
});

test("a lamp goes through its states", () => {
  const steps = [
    { ms: 1, what: "made" as const, lamp: "a" }, { ms: 2, what: "placed" as const, lamp: "a", on: "tux" }, { ms: 3, what: "started" as const, lamp: "a", on: "tux" },
    { ms: 4, what: "ready" as const, lamp: "a", on: "tux" }, { ms: 5, what: "deleted" as const, lamp: "a", on: "tux" }, { ms: 6, what: "gone" as const, lamp: "a", on: "tux" },
  ];
  assert.deepEqual(steps.map((_, i) => after([], steps.slice(0, i + 1)).map((l) => `${l.state} ${l.on}`).join()), ["waiting ", "starting tux", "starting tux", "on tux", "stopping tux", ""]);
});

test("nobody is lit while all are killed, and five are wanted behind Git's back", () => {
  const { all, drift } = runs;
  assert.equal(lit(all, 1000), 0);
  assert.deepEqual([0, drift.run.ms].map((ms) => boxAt(drift, ms, -1).wanted), [3, 3]);
  assert.equal(boxAt(drift, drift.run.steps.find((s) => s.what === "changed")!.ms, -1).wanted, 5);
});

test("a recording is always called one", () => {
  const { one } = runs, count = { asked: 13, missed: 0, dark: 0, slowest: 3 };
  assert.match(recorded(one), /^recorded (on a copy of my homelab )?on [A-Z][a-z]+ \d+, 20\d\d$/);
  assert.equal(recorded({ ...one, copy: true, run: { ...one.run, at: 1798247015 } }), "recorded on a copy of my homelab on December 26, 2026");
  assert.equal(story(one.run, "I")[0]!.who, "I");
  assert.match(report(one.run, count, true), /^One lamp, from a recording: [\d.]+ seconds from the button until all was well\. I asked 13 times in the meantime, and somebody answered every time\.$/);
});
