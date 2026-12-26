import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { News } from "./connection.ts";
import type { Box, Experiment, Lamp, Panel, Run } from "./protocol.ts";
import { Sockets } from "./sockets.ts";
import { Tape } from "./tape.ts";
import { ago, button, report, status, story } from "./words.ts";

const live = JSON.parse(readFileSync(new URL("../../protocol/live.json", import.meta.url), "utf8"));
const quiet: Box = live.box[0].answer, busy: Box = live.box[1].answer, away: Box = live.box[2].answer;
const lamp = (id: string, state: Lamp["state"] = "on"): Lamp => ({ id, state, on: "tux", version: "1" });
const news = (change: Partial<News> = {}): News => ({ there: true, panel: null, looked: 0, ahead: 0, box: quiet, boxAt: 0, here: 1, crowded: false, ...change });

test("the strip says how good the line is", () => {
  const panel: Panel = live.panel[0].answer, real = { ...panel, pretend: undefined } as unknown as Panel;
  const down = { ...real, machines: real.machines.map((m) => ({ ...m, up: m.name !== "tux" })) };
  const old = 6 * 60_000;
  for (const [now, change, good, text] of [
    [0, { there: null }, false, "Looking for the homelab"],
    [0, { there: false }, false, "My homelab doesn't answer"],
    [0, { looked: null }, false, "Nobody has looked at the homelab yet"],
    [old, { panel: real }, false, "The last reading is 6 minutes old"],
    [1000, { panel: real }, true, "Live, just now"],
    [4000, { panel: { ...real, pretend: true } }, true, "Made up, 4 s ago"],
    [4000, { panel: real, here: 6 }, true, "Live, 4 s ago, and 6 of you are watching"],
    [4000, { panel: down, here: 6 }, true, "Live, 4 s ago, but tux is down"],
  ] as [number, Partial<News>, boolean, string][]) assert.deepEqual(status(news(change), now), { good, text });
});

test("lamps stay in their socket", () => {
  const sockets = new Sockets(4);
  const ids = () => sockets.lamps.map((l) => l?.id ?? "-").join("");
  sockets.place([lamp("a"), lamp("b"), lamp("c")]);
  assert.equal(ids(), "abc-");
  sockets.place([lamp("d", "starting"), lamp("c"), lamp("b", "stopping"), lamp("a")]);
  assert.equal(ids(), "abcd");
  assert.equal(sockets.lamps[1]!.state, "stopping");
  sockets.place([lamp("a"), lamp("c"), lamp("d")]);
  assert.equal(ids(), "a-cd");
  sockets.place([lamp("a"), lamp("c"), lamp("d"), lamp("e"), lamp("f")]);
  assert.equal(ids(), "aecd");
  assert.equal(sockets.where("b"), 1);
  assert.equal(sockets.where("f"), undefined);
});

test("the paper keeps what it needs", () => {
  const tape = new Tape();
  tape.lamps([lamp("a"), null], 1000);
  tape.lamps([lamp("a"), null], 1500);
  tape.lamps([lamp("a", "stopping"), lamp("b", "starting")], 2000);
  tape.lamps([null, lamp("b")], 3000);
  assert.deepEqual(tape.bands.map((b) => [b.socket, b.state, b.from, b.to]), [
    [0, "on", 1000, 2000], [0, "stopping", 2000, 3000], [1, "starting", 2000, 3000], [1, "on", 3000, null],
  ]);
  tape.forget(2500);
  assert.equal(tape.bands.length, 3);
  tape.lift(4000);
  assert.ok(tape.bands.every((b) => b.to !== null));
});

test("counts what a visitor missed", () => {
  const tape = new Tape();
  for (const [at, who] of [[0, "a"], [250, null], [500, null], [750, null], [1000, "b"], [1250, null], [1500, "b"], [9000, null]] as const) tape.answer(at, who, 30);
  assert.deepEqual(tape.count(0, 2000), { asked: 7, missed: 4, dark: 500, slowest: 30 });
  assert.deepEqual(tape.count(8000, 9500), { asked: 1, missed: 1, dark: 0, slowest: 0 });
});

test("the button says why it's locked", () => {
  assert.deepEqual(button(news(), "one", null, 0).can, true);
  for (const [what, n, now, says] of [
    ["one", news({ there: null, box: null }), 0, /Looking/],
    ["one", news({ box: null, crowded: true }), 0, /no room/],
    ["one", news({ there: false, box: null }), 0, /doesn't answer/],
    ["one", news({ box: away }), 0, /isn't there/],
    ["one", news({ box: busy }), 0, /Somebody else/],
    ["one", news({ box: { ...quiet, wait: 3 } }), 1500, /2 seconds of rest/],
    ["drift", news({ box: { ...quiet, waits: { drift: 212 } } }), 2000, /In 4 minutes/],
    ["drift", news({ box: { ...quiet, waits: { drift: 212 } } }), 151_000, /In 61 seconds/],
  ] as [Experiment, News, number, RegExp][]) {
    const b = button(n, what, null, now);
    assert.equal(b.can, false);
    assert.match(b.text, says);
  }
  assert.equal(button(news({ box: busy }), "one", busy.run!.id, 0).title, "Working");
  assert.equal(button(news({ box: { ...quiet, wait: 3, waits: { drift: 212 } } }), "all", null, 3000).can, true);
  assert.equal(button(news({ box: { ...quiet, waits: { drift: 212 } } }), "drift", null, 212_000).can, true);
});

test("a run is told in few lines, one for each kind of thing", () => {
  const run: Run = { id: 1, what: "all", at: 0, ms: 3100, done: true, steps: [
    { ms: 0, what: "asked" },
    ...["a", "b", "c"].map((lamp, i) => ({ ms: 20 + i * 9, what: "gone" as const, lamp, on: "tux" })),
    ...["d", "e", "f"].flatMap((lamp, i) => [{ ms: 60 + i * 4, what: "made" as const, lamp }, { ms: 70 + i * 4, what: "placed" as const, lamp, on: i ? "cachyos" : "tux" }]),
    { ms: 900, what: "started", lamp: "d", on: "tux" }, { ms: 2600, what: "ready", lamp: "d", on: "tux" },
    { ms: 2700, what: "ready", lamp: "e", on: "cachyos" }, { ms: 3100, what: "ready", lamp: "f", on: "cachyos" },
  ] };
  const lines = story(run, true);
  assert.deepEqual(lines.map((l) => l.who), ["You", "Glove", "ReplicaSet", "Scheduler", "Kubelet on tux", "Kubelet on tux and cachyos"]);
  assert.equal(lines[1]!.text, "kills a, b and c.");
  assert.equal(lines[3]!.text, "picks tux and cachyos for them.");
  assert.equal(story(run, false)[0]!.who, "A visitor");
});

test("every step of every experiment has a sentence", () => {
  const steps = ["asked", "changed", "deleted", "made", "placed", "started", "ready", "gone", "reverted", "helped", "failed"] as const;
  for (const what of ["one", "all", "new", "bad", "drift"] as const) {
    for (const line of story({ id: 1, what, at: 0, ms: 1, done: true, steps: steps.map((s) => ({ ms: 0, what: s, lamp: "x7k2p", on: "tux" })) }, true)) {
      assert.match(line.text, /^[a-z].*\.$/);
      assert.doesNotMatch(line.text, /undefined|  /);
    }
  }
});

test("the report counts honestly", () => {
  const run: Run = { id: 1, what: "one", at: 0, ms: 6123, done: true, steps: [] };
  assert.equal(report(run, { asked: 14, missed: 0, dark: 0, slowest: 40 }), "One lamp: 6.1 seconds from the button until all was well. Your browser asked 14 times in the meantime, and somebody answered every time.");
  assert.match(report({ ...run, what: "all" }, { asked: 14, missed: 9, dark: 2210, slowest: 40 }), /got no answer 9 times, for 2\.2 seconds\.$/);
  assert.match(report(run, { asked: 14, missed: 1, dark: 250, slowest: 40 }), /got no answer once\.$/);
  assert.equal(report(run, { asked: 0, missed: 0, dark: 0, slowest: 0 }), "One lamp: 6.1 seconds from the button until all was well.");
  assert.match(report({ ...run, steps: [{ ms: 90_000, what: "failed" }] }, { asked: 9, missed: 9, dark: 9, slowest: 0 }), /really went wrong/);
});

test("ago", () => {
  const minute = 60_000, now = Date.UTC(2026, 11, 26, 12);
  for (const [minutes, says] of [[0.3, "just now"], [1, "1 minute ago"], [59, "59 minutes ago"], [61, "1 hour ago"], [47 * 60, "47 hours ago"], [72 * 60, "3 days ago"], [30 * 24 * 60, "on November 26"]] as const) {
    assert.equal(ago(now, now - minutes * minute), says);
  }
});
