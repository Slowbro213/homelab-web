import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { News } from "./connection.ts";
import type { Box, Experiment, Panel, Run } from "./protocol.ts";
import { Tape } from "./tape.ts";
import { ago, button, plans, reading, report, status, story } from "./words.ts";

const live = JSON.parse(readFileSync(new URL("../../protocol/live.json", import.meta.url), "utf8"));
const quiet: Box = live.box[0].answer, busy: Box = live.box[1].answer, away: Box = live.box[2].answer;
const news = (change: Partial<News> = {}): News => ({ there: true, panel: null, looked: 0, ahead: 0, box: quiet, boxAt: 0, here: 1, crowded: false, log: null, words: null, ...change });

test("says how good the line is", () => {
  const panel: Panel = live.panel[0].answer, real = { ...panel, pretend: undefined } as unknown as Panel;
  const down = { ...real, machines: real.machines.map((m) => ({ ...m, up: m.name !== "tux" })) };
  const old = 6 * 60_000;
  for (const [now, change, state, text] of [
    [0, { there: null }, "", "Looking for my homelab"],
    [0, { there: false }, "bad", "My homelab doesn't answer"],
    [0, { looked: null }, "", "There's no reading of my homelab yet"],
    [old, { panel: real }, "", "The last reading is 6 minutes old"],
    [1000, { panel: real }, "good", "Live, just now"],
    [4000, { panel: { ...real, pretend: true } }, "good", "Made up, 4 s ago"],
    [4000, { panel: real, here: 6 }, "good", "Live, 4 s ago, and 6 of you are here"],
    [4000, { panel: down, here: 6 }, "bad", "Live, 4 s ago, but tux is down"],
  ] as [number, Partial<News>, string, string][]) {
    const it = status(news(change), now);
    assert.deepEqual([it.good ? "good" : it.bad ? "bad" : "", it.text], [state, text]);
  }
});

test("says how good the logs are", () => {
  const lines = live.log[0].answer.lines, fine: Parameters<typeof reading>[0] = { recorded: false, kept: null, lost: false, looked: 0, lines, pretend: false };
  const kept = { log: { at: Date.UTC(2026, 11, 26, 18), lines }, words: {} as never };
  for (const [change, there, now, text] of [
    [{ looked: undefined, lines: [] }, null, 0, "Looking for the logs."],
    [{ lines: [] }, true, 1000, "Looking for the logs."],
    [{ looked: null, lines: [] }, true, 0, "Lookout hasn't read the logs yet."],
    [{ lost: true, lines: [] }, true, 0, "I can't get to the logs right now."],
    [{}, true, 1000, "The newest of 7 lines, read just now."],
    [{ pretend: true }, true, 31_000, "The newest of 7 made-up lines, read 31 s ago."],
    [{}, true, 12 * 60_000, "Lookout hasn't got to the logs for 12 minutes, so there may be newer lines."],
    [{}, false, 1000, "My homelab doesn't answer anymore, so nothing new comes in."],
    [{ recorded: true, kept, lines: [] }, false, 0, "My homelab doesn't answer. Recorded on December 26, 2026."],
    [{ recorded: true, lines: [] }, false, 0, "My homelab doesn't answer, and I can't get to the recording either."],
  ] as [Partial<typeof fine>, boolean | null, number, string][]) assert.equal(reading({ ...fine, ...change }, there, 7, now), text);
});

test("counts what a visitor missed", () => {
  const tape = new Tape();
  for (const [at, who] of [[0, "a"], [250, null], [500, null], [750, null], [1000, "b"], [1250, null], [1500, "b"], [9000, null]] as const) tape.answer(at, who, 30);
  assert.deepEqual(tape.count(0, 2000), { asked: 7, missed: 4, dark: 500, slowest: 30 });
  assert.deepEqual(tape.count(8000, 9500), { asked: 1, missed: 1, dark: 0, slowest: 0 });
});

test("whoever may not break anything hears why", () => {
  assert.deepEqual(button(news(), "one", null, 0), { can: true, text: plans.one });
  for (const [what, n, now, says] of [
    ["one", news({ there: null, box: null }), 0, /Looking for/],
    ["one", news({ box: null, crowded: true }), 0, /no room/],
    ["one", news({ box: away }), 0, /isn't running/],
    ["one", news({ box: busy }), 0, /^Somebody else was faster/],
    ["one", news({ box: { ...quiet, wait: 3 } }), 1500, /2 seconds of rest/],
    ["drift", news({ box: { ...quiet, waits: { drift: 212 } } }), 2000, /in 4 minutes/],
    ["drift", news({ box: { ...quiet, waits: { drift: 212 } } }), 151_000, /in 61 seconds/],
  ] as [Experiment, News, number, RegExp][]) {
    const b = button(n, what, null, now);
    assert.equal(b.can, false);
    assert.match(b.text, says);
  }
  assert.equal(button(news({ box: busy }), "one", busy.run!.id, 0).text, plans[busy.run!.what]);
  // Without the homelab, there's a recording.
  const played = button(news({ there: false, box: null }), "one", null, 0);
  assert.equal(played.can, true);
  assert.match(played.text, /what happened another time/);
  assert.deepEqual(button(news({ there: false, box: busy, recording: { lamps: [], run: busy.run!, answers: [] } }), "one", null, 0), { can: false, text: plans[busy.run!.what] });
  assert.equal(button(news({ box: { ...quiet, wait: 3, waits: { drift: 212 } } }), "all", null, 3000).can, true);
  assert.equal(button(news({ box: { ...quiet, waits: { drift: 212 } } }), "drift", null, 212_000).can, true);
});

const steps = (text: string) => text.trim().split("\n").map((line) => {
  const [ms, what, lamp, on] = line.trim().split(" ");
  return { ms: Number(ms), what, ...lamp && { lamp }, ...on && { on } } as Run["steps"][number];
});

test("a run is told in few lines, one for each kind of thing", () => {
  // From a real one.
  const run: Run = { id: 1, what: "all", at: 0, ms: 2133, done: true, steps: steps(`
    0 asked
    5 deleted tpkqg tux
    11 gone tpkqg tux
    14 made fwkzj
    20 deleted 4tm9n cachyos
    22 placed fwkzj tux
    27 gone 4tm9n cachyos
    33 made g7k89
    35 placed g7k89 cachyos
    35 deleted wdkwb cachyos
    42 gone wdkwb cachyos
    52 made 6zwfr
    54 placed 6zwfr cachyos
    1118 started 6zwfr cachyos
    1122 started g7k89 cachyos
    1131 started fwkzj tux
    2123 ready g7k89 cachyos
    2130 ready 6zwfr cachyos
    2133 ready fwkzj tux`) };
  assert.deepEqual(story(run, "You").map(({ who, text }) => `${who} ${text}`), [
    "You pressed the button.",
    "Glove kills tpkqg, 4tm9n and wdkwb.",
    "ReplicaSet counts too few, wants three, and orders fwkzj, g7k89 and 6zwfr.",
    "Scheduler picks cachyos and tux for them.",
    "Kubelets on cachyos and tux have started 6zwfr, g7k89 and fwkzj, and ask whether they're ready.",
    "Kubelets on cachyos and tux hear that g7k89, 6zwfr and fwkzj are ready. From now on, they answer visitors.",
  ]);
  assert.equal(story(run, "A visitor")[0]!.who, "A visitor");
  // Sometimes it's only heard that they're gone.
  assert.equal(story({ ...run, steps: run.steps.filter((s) => s.what !== "deleted") }, "You")[1]!.text, "kills tpkqg, 4tm9n and wdkwb.");
});

test("one that's sent away before it's there doesn't get ready", () => {
  const run: Run = { id: 1, what: "drift", at: 0, ms: 3990, done: true, steps: steps(`
    0 asked
    8 changed
    16 made vhgsh
    18 made k6xqn
    20 placed vhgsh tux
    22 placed k6xqn cachyos
    240 reverted
    250 deleted k6xqn cachyos
    252 deleted vhgsh tux
    860 started vhgsh tux
    872 started k6xqn cachyos
    3940 gone vhgsh tux
    3990 gone k6xqn cachyos`) };
  assert.deepEqual(story(run, "You").slice(4).map(({ who, text }) => `${who} ${text}`), [
    "Argo CD has compared the cluster with Git, and wants three again.",
    "ReplicaSet counts five, wants three, and sends k6xqn and vhgsh away.",
    "Kubelets on cachyos and tux have only just started vhgsh and k6xqn, and stop them again.",
    "Kubelets on cachyos and tux say that vhgsh and k6xqn are gone.",
  ]);
});

test("every step of every experiment has a sentence", () => {
  const steps = ["asked", "changed", "deleted", "made", "placed", "started", "ready", "gone", "reverted", "helped", "failed"] as const;
  for (const what of ["one", "all", "new", "bad", "drift"] as const) {
    for (const line of story({ id: 1, what, at: 0, ms: 1, done: true, steps: steps.map((s) => ({ ms: 0, what: s, lamp: "x7k2p", on: "tux" })) }, "You")) {
      assert.match(line.text, /^[a-z].*\.$/);
      assert.doesNotMatch(line.text, /undefined|  /);
    }
  }
});

test("the report counts honestly", () => {
  const run: Run = { id: 1, what: "one", at: 0, ms: 6123, done: true, steps: [] };
  assert.deepEqual(report(run, { asked: 14, missed: 0, dark: 0, slowest: 40 }), { title: "There were three again after 6.1 seconds.", text: "Your browser asked 14 times in the meantime, and got an answer every time." });
  assert.match(report({ ...run, what: "all" }, { asked: 14, missed: 9, dark: 2210, slowest: 40 }).text, /got no answer 9 times, for 2\.2 seconds\.$/);
  assert.match(report({ ...run, what: "all", ms: 2133 }, { asked: 18, missed: 12, dark: 3190, slowest: 40 }).text, /asked 18 times and got no answer 12 times, for 3\.2 seconds\. Traefik only hears/);
  assert.match(report(run, { asked: 14, missed: 1, dark: 250, slowest: 40 }).text, /got no answer once\.$/);
  assert.match(report(run, { asked: 14, missed: 1, dark: 250, slowest: 40 }, true).text, /^I asked/);
  assert.equal(report(run, { asked: 0, missed: 0, dark: 0, slowest: 0 }).text, "");
  assert.match(report({ ...run, steps: [{ ms: 90_000, what: "failed" }] }, { asked: 9, missed: 9, dark: 9, slowest: 0 }).title, /really went wrong/);
});

test("ago", () => {
  const minute = 60_000, now = Date.UTC(2026, 11, 26, 12);
  for (const [minutes, says] of [[0.3, "just now"], [1, "1 minute ago"], [59, "59 minutes ago"], [61, "1 hour ago"], [47 * 60, "47 hours ago"], [72 * 60, "3 days ago"], [30 * 24 * 60, "on November 26"]] as const) {
    assert.equal(ago(now, now - minutes * minute), says);
  }
});
