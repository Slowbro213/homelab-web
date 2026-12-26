import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";
import { Connection, isOld, tooOld, type News } from "./connection.ts";
import { boxed } from "./pods.ts";

const live = JSON.parse(readFileSync(new URL("../../protocol/live.json", import.meta.url), "utf8"));
const panel = JSON.stringify(live.panel[0].answer), box = JSON.stringify(live.box[0].answer);

class Stream {
  static all: Stream[] = [];
  heard = new Map<string, (e: unknown) => void>();
  readyState = 0;
  closed = false;
  url: string;
  constructor(url: string) { this.url = url; Stream.all.push(this); }
  addEventListener(name: string, what: (e: never) => void) { this.heard.set(name, what as (e: unknown) => void); }
  close() { this.closed = true; this.readyState = 2; }
  say(name: string, data = "") { this.heard.get(name)?.({ data }); }
  refuse() { this.readyState = 2; this.say("error"); }
}

function start(answer: () => Promise<string> = async () => panel) {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_798_240_100_000 });
  Stream.all = [];
  const told: News[] = [], asked: string[] = [];
  const line = new Connection("https://k.example", (n) => told.push(n), {
    stream: (url) => new Stream(url) as never, ask: (url) => { asked.push(url); return answer(); }, now: Date.now,
  });
  line.watch(true);
  return { line, told, asked, stream: () => Stream.all.at(-1)! };
}
const settle = () => new Promise(setImmediate);
test.afterEach(() => mock.timers.reset());

test("hears what's in the logs", () => {
  const { line, stream } = start();
  stream().say("log", JSON.stringify(live.log[0].answer));
  stream().say("words", JSON.stringify(live.words[0].answer));
  const { there, log, words } = line.news;
  assert.deepEqual([there, log, words], [true, live.log[0].answer, live.words[0].answer]);
  // One in a version that this page doesn't know changes nothing.
  stream().say("log", '{"v": 3}');
  assert.equal(line.news.log, log);
});

test("listens, and knows how old a reading is", () => {
  const { line, stream } = start();
  assert.equal(line.news.there, null);
  assert.equal(stream().url, "https://k.example/live");
  stream().say("panel", panel);
  stream().say("box", box);
  stream().say("company", '{"here":3}');
  assert.equal(line.news.there, true);
  assert.equal(line.news.here, 3);
  assert.equal(line.news.box?.lamps.length, 3);
  assert.equal(line.news.looked, Date.now() - 4000);
  assert.equal(isOld(line.news, Date.now()), false);
  assert.equal(isOld(line.news, Date.now() + tooOld), true);
});

test("a reading that nobody took is old, and an unknown version is no reading", () => {
  const { line, told, stream } = start();
  stream().say("panel", panel.replace('"v":2', '"v":3'));
  stream().say("panel", "<html>");
  assert.equal(told.length, 0);
  stream().say("panel", JSON.stringify(live.panel[2].answer));
  assert.equal(line.news.there, true);
  assert.equal(isOld(line.news, Date.now()), true);
});

test("asks when there's no stream, and tries it again later", async () => {
  const { line, asked, stream } = start();
  stream().refuse();
  await settle();
  assert.deepEqual(asked, ["https://k.example/panel"]);
  assert.equal(line.news.there, true);
  assert.equal(line.news.crowded, true);
  mock.timers.tick(15_000);
  await settle();
  assert.equal(asked.length, 2);
  mock.timers.tick(45_000);
  await settle();
  assert.equal(Stream.all.length, 2);
  stream().say("panel", panel);
  const before = asked.length;
  mock.timers.tick(120_000);
  await settle();
  assert.equal(asked.length, before, "a stream is enough");
  assert.equal(line.news.crowded, false);
});

test("nobody there", async () => {
  const { line, stream } = start(async () => { throw new Error("no"); });
  stream().say("box", box);
  stream().refuse();
  await settle();
  assert.equal(line.news.there, false);
  assert.equal(line.news.box, null, "a button without a line does nothing");
});

test("a hidden tab hangs up after a while, and one that's back listens again", () => {
  const { line } = start();
  line.watch(false);
  mock.timers.tick(10_000);
  line.watch(true);
  mock.timers.tick(60_000);
  assert.equal(Stream.all.length, 1);
  assert.equal(Stream.all[0]!.closed, false);
  line.watch(false);
  mock.timers.tick(30_000);
  assert.equal(Stream.all[0]!.closed, true);
  line.watch(true);
  assert.equal(Stream.all.length, 2);
});

test("those without a line see what the last look around has found", () => {
  const lamps = boxed({ ...live.panel[0].answer, parts: [{ name: "glovebox", asleep: [], pods: [
    { name: "lamp-6c9d5f7b8c-x7k2p", on: "tux", state: "on", restarts: 0, since: 1, cpu: 1, memory: 1 }, { name: "lamp-6c9d5f7b8c-q9wz4", on: "", state: "starting", restarts: 0, since: 1, cpu: 1, memory: 1 }] }] });
  assert.deepEqual(lamps?.map((l) => [l.id, l.on, l.state]), [["x7k2p", "tux", "on"], ["q9wz4", "", "waiting"]]);
  assert.equal(boxed(null), null);
});
