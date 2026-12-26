import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { Logs, type Kept } from "./logs.ts";
import type { Log, LogLine, Run } from "./protocol.ts";

const begin = 1_798_310_400_000;
const line = (n: number, change: Partial<LogLine> = {}): LogLine => ({ id: `${n}`, at: begin + n * 1000, kind: "zot.pushed", text: ["pushed"], ...change });
const log = (lines: LogLine[], age: number | null = 0): Log => ({ v: 2, now: begin / 1000, age, lines });
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function start(answers: Record<string, () => unknown>) {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: begin });
  const told: string[][] = [], asked: string[] = [];
  const logs = new Logs("https://k.example", "/lines.json", (news) => told.push(news.map((l) => l.id)), async (address) => {
    asked.push(address);
    const answer = answers[address]?.();
    if (answer === undefined) throw new Error("404");
    return JSON.stringify(answer);
  });
  const pass = async (ms: number) => { mock.timers.tick(ms); await settle(); };
  return { logs, told, asked, pass };
}
test.afterEach(() => mock.timers.reset());

test("only asks for all lines if somebody wants to read them, and then only once", async () => {
  const all = log([line(3), line(2), line(1)]), { logs, told, asked, pass } = start({ "https://k.example/log": () => all });
  logs.reach(true, true);
  logs.hear(log([line(3)]));
  await pass(60_000);
  assert.deepEqual([asked, told], [[], [[]]], "nothing is new for whoever hears of it for the first time");
  logs.want(true);
  await pass(0);
  assert.deepEqual([asked.length, logs.lines.map((l) => l.id)], [1, ["3", "2", "1"]]);
  // From now on, the stream says what's new.
  logs.hear(log([line(4), line(3)]));
  await pass(60_000);
  assert.deepEqual([asked.length, told.at(-1), logs.lines.length], [1, ["4"], 4]);
  // This page knows none of these, so there may be more.
  logs.hear(log([line(20), line(19)]));
  await pass(0);
  assert.equal(asked.length, 2);
});

test("goes on asking without a stream, and when nobody has an answer", async () => {
  let there = false;
  const { logs, asked, pass } = start({ "https://k.example/log": () => there ? log([line(1)], 12) : undefined });
  logs.want(true);
  await pass(20_000);
  assert.equal(asked.length, 0, "nobody knows yet whether the homelab is there");
  logs.reach(true, false);
  await pass(0);
  assert.deepEqual([asked.length, logs.lost], [1, true]);
  there = true;
  await pass(5000);
  assert.deepEqual([asked.length, logs.lost, logs.looked], [2, false, begin + 25_000 - 12_000]);
  await pass(15_000);
  assert.equal(asked.length, 3);
  logs.want(false);
  await pass(60_000);
  assert.equal(asked.length, 3);
});

test("has a recording while the homelab is away, and real lines are better", async () => {
  const kept = { log: { at: begin, lines: [line(1)] }, words: {} } as unknown as Kept, { logs, told, asked, pass } = start({ "/lines.json": () => kept, "https://k.example/log": () => log([line(7)]) });
  logs.want(true);
  logs.reach(false, false);
  await pass(0);
  await pass(60_000);
  assert.deepEqual([asked, logs.recorded, logs.lines, told], [["/lines.json"], true, [line(1)], [[]]]);
  logs.reach(true, true);
  await pass(0);
  assert.deepEqual([logs.recorded, logs.lines], [false, [line(7)]]);
  // They're still true after it's gone again.
  logs.reach(false, true);
  assert.deepEqual([logs.recorded, logs.lines], [false, [line(7)]]);
});

test("finds what the logs say about an experiment", () => {
  const { logs } = start({}), run = { ms: 5000 } as Run;
  logs.hear(log([
    line(80, { part: "glovebox" }), line(30, { part: "glovebox" }), line(20, { part: "chess" }),
    line(15, { part: "argocd", text: ["app=", ["app", "glovebox"]] }), line(9, { part: "glovebox" }),
  ]));
  assert.deepEqual(logs.around(run, begin + 10_000).map((l) => l.id), ["30", "15"]);
});
