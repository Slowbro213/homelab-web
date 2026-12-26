import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Verdict } from "./protocol.ts";
import { path, summary } from "./verdict.ts";

const verdict = (more: Partial<Verdict>): Verdict => ({ v: 2, ms: 14, result: "stopped", by: "pod-security", reasons: [{ rule: "privileged", text: "no" }], ...more });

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
