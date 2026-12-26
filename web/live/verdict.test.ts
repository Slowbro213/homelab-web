import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Verdict } from "./protocol.ts";
import { opinions, path, summary } from "./verdict.ts";

const verdict = (more: Partial<Verdict>): Verdict => ({ v: 2, ms: 14, result: "stopped", by: "pod-security", reasons: [{ rule: "privileged", text: "no" }], ...more });

test("nobody behind the one who said no has seen it", () => {
  assert.deepEqual(opinions(verdict({})).map((w) => w.text), ["let it pass", "stopped it", "wasn't asked"]);
  assert.deepEqual(opinions(verdict({ by: "limits" })).map((w) => [w.asked, w.no]), [[true, true], [false, false], [false, false]]);
  assert.ok(opinions(verdict({ result: "passed", by: "", reasons: [] })).every((w) => w.asked && !w.no));
  assert.ok(opinions(verdict({ result: "unclear", by: "", reasons: [] })).every((w) => !w.asked));
});

test("the summary", () => {
  assert.equal(summary(verdict({})), "Stopped by Pod Security after 14 ms, for 1 reason. In its own words:");
  assert.match(summary(verdict({ result: "passed", by: "", reasons: [] })), /past all three, in 14 ms/);
  assert.match(summary(verdict({ result: "unclear", by: "", reasons: [] })), /wasn't clear/);
});

test("the look hides exactly the lines that belong to a switch", () => {
  const { switches } = JSON.parse(readFileSync("protocol/gate.json", "utf8")) as { switches: string[] };
  const look = readFileSync("web/look/guards.css", "utf8");
  for (const name of switches) {
    assert.ok(look.includes(`.guards:not(:has([value="${name}"]:checked)) [data-if="${name}"]`), name);
    assert.ok(look.includes(`.guards:has([value="${name}"]:checked) [data-unless="${name}"]`), name);
  }
  assert.equal(path([]), "none");
  assert.equal(path(["memory", "latest"]), "memory,latest");
});
