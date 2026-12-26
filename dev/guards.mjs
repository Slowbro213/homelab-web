// Asks the guards of the copy that copy.sh made about all 64 manifests that visitors can
// put together, through keyhole like the page does, and says what they answered.
//
//   node dev/guards.mjs [http://keyhole.localhost:8088]
import { readFile } from "node:fs/promises";

const keyhole = process.argv[2] ?? "http://keyhole.localhost:8088", page = process.env.SITE ?? "http://homelab.localhost:8089";
const { switches } = JSON.parse(await readFile(new URL("../protocol/gate.json", import.meta.url), "utf8"));
const wait = (ms) => new Promise((go) => setTimeout(go, ms));

/** Asks like a visitor of their own, because everyone may only ask a few times. */
async function ask(choice, visitor) {
  for (let i = 0; i < 20; i++) {
    const answer = await fetch(`${keyhole}/gate/${choice || "none"}`, { method: "POST", headers: { Origin: page, "CF-Connecting-IP": `198.51.100.${visitor}` } });
    if (answer.ok) return answer.json();
    if (answer.status !== 429 && answer.status !== 503) throw new Error(`${choice}: ${answer.status} ${await answer.text()}`);
    await wait(1000);
  }
  throw new Error(`${choice}: too busy`);
}

const all = Array.from({ length: 2 ** switches.length }, (_, n) => switches.filter((_, i) => n >> i & 1).join(","));
const texts = new Map(), counts = {}, times = [], unclear = [];
for (const [i, choice] of all.entries()) {
  await wait(500); // Everyone together may ask twice a second.
  const { result, by, reasons, ms } = await ask(choice, 1 + i % 60);
  times.push(ms);
  const who = result === "stopped" ? by : result;
  counts[who] = (counts[who] ?? 0) + 1;
  if (result === "unclear") unclear.push(choice);
  if (result === "passed") console.log(`passed: ${choice || "nothing switched on"}`);
  for (const r of reasons) texts.set(`${by} | ${r.rule} | ${r.text}`, choice);
}
console.log(counts, `${Math.min(...times)} to ${Math.max(...times)} ms`);
if (unclear.length) console.log("unclear:", unclear);
for (const [text, choice] of [...texts].sort()) console.log(`${text}   (${choice})`);
process.exitCode = counts.passed === 1 && !unclear.length ? 0 : 1;
