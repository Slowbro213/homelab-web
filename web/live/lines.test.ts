import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { behind, Journal, length, short, tell, titles, when, type Kind } from "./lines.ts";
import type { LogLine } from "./protocol.ts";

const kinds = JSON.parse(readFileSync(new URL("../../protocol/lines.json", import.meta.url), "utf8")) as { kind: string; values: Record<string, string>; example: LogLine }[];
const example = (kind: string, more: Partial<LogLine> = {}): LogLine => ({ ...kinds.find((k) => k.kind === kind)!.example, ...more });
const says = (kind: string, ...says: string[]): Kind => ({ kind, layer: "", who: "", says, why: "", means: {}, types: kinds.find((k) => k.kind === kind)!.values });
const called = titles([{ space: "rustfs", title: "RustFS" }, { space: "monitoring", title: "A" }, { space: "monitoring", title: "B" }], [{ space: "dedup", name: "pipeline", title: "Dedup's worker" }]);

test("values are said the way people say them", () => {
  for (const [kind, sentence, want] of [
    ["systemd.booted", "{on} in {total}", "tux in 35 seconds"],
    ["systemd.ended", "{cpu} and {memory}", "1.4 seconds and 38 MiB"],
    ["k3s.forgot", "{until} in {took}", "69,266,133 in 35 ms"],
    ["k3s.up", "{pod}", "xxzlq"],
    ["rustfs.scanned", "{took}", "6 minutes"],
    ["vault.refused", "{space}", "RustFS"],
    ["keda.woke", "{name}", "Dedup's worker"],
    ["zot.pushed", "{image}", "keyhole"],
    ["glove.wish", "{wish}", "pull one out"],
  ] as const) assert.equal(tell(example(kind), says(kind, sentence), called), want);
  assert.equal(called("monitoring", ""), undefined);
  assert.deepEqual([length("41min 1.301s"), length("1h0m2.5s"), length("0")], [2_461_301, 3_602_500, 0]);
  assert.deepEqual([short("lamp-885dbcd64-xxzlq"), short("postgres-ha-4")], ["xxzlq", "postgres-ha"]);
});

test("the first sentence that has everything it needs", () => {
  const kind = says("systemd.ended", "{pod}", "{memory}", "{cpu}");
  assert.equal(tell(example("systemd.ended", { pod: "ghosts-7d9c4f5b8d-x7k2p" }), kind, called), "ghosts");
  assert.equal(tell(example("systemd.ended"), kind, called), "38 MiB");
  assert.equal(tell(example("systemd.ended", { text: [["cpu", "46ms"]] }), kind, called), "46 ms");
});

test("a line that comes often keeps its place, and is new each time", () => {
  const journal = new Journal(), one = example("k3s.forgot", { at: 1000 }), two = example("k3s.up", { at: 2000 });
  assert.equal(journal.add([one, two]).length, 2);
  assert.equal(journal.add([one, two]).length, 0);
  assert.deepEqual(journal.add([{ ...one, at: 3000, times: 2, since: 1000 }]).map((l) => l.times), [2]);
  assert.deepEqual(journal.lines.map((l) => l.at), [3000, 2000]);
  assert.equal(when(journal.lines[0]!, 63_000, false), "2 times this hour, last 1 minute ago, on cachyos");
});

test("every line is behind the step that it's closest to", () => {
  const told = [{ ms: 0, what: "asked" as const, lamps: [] }, { ms: 10, what: "made" as const, lamps: ["xxzlq"] }, { ms: 900, what: "made" as const, lamps: ["abcde"] }, { ms: 1500, what: "deleted" as const, lamps: ["fghij"] }];
  const pod = "lamp-885dbcd64-xxzlq", scaled = (at: number, way: string) => example("event.scaled", { at, text: [["way", way]] });
  const all = behind(told, [example("glove.wish", { at: 5000 }), scaled(5012, "up"), example("event.made", { at: 5013, pod }), scaled(5905, "up"), scaled(6490, "down"), example("vault.read", { at: 5000 })], 5000);
  assert.deepEqual(all.map((lines) => lines.map((l) => l.kind)), [["glove.wish"], ["event.scaled", "event.made"], ["event.scaled"], ["event.scaled"]]);
});
