// Breaks the three and writes down what happens, for visitors who come while the homelab
// is off. Whoever looks at the page in the meantime sees it, too.
//
//   node dev/record.mjs one all        on the copy that copy.sh made
//   SITE=https://homelab.thanaspapa.com KEYHOLE=https://keyhole.thanaspapa.com node dev/record.mjs one all new bad drift
//
// The runs go into web/live/recordings.json, and the others in there stay as they are.
import { readFile, writeFile } from "node:fs/promises";
import { after } from "../web/live/replay.ts";

const site = process.env.SITE ?? "http://homelab.localhost:8089", keyhole = process.env.KEYHOLE ?? "http://keyhole.localhost:8088";
const file = new URL("../web/live/recordings.json", import.meta.url);
const order = ["one", "all", "new", "bad", "drift"], chosen = process.argv.slice(2);
if (!chosen.length || chosen.some((what) => !order.includes(what))) throw new Error(`Say which ones: ${order.join(", ")}`);

const wait = (ms) => new Promise((go) => setTimeout(go, ms));
const boxes = []; // everything that keyhole has said about the lamps, and when
const lines = new AbortController();

async function listen() {
  const answer = await fetch(`${keyhole}/live`, { headers: { Origin: site }, signal: lines.signal });
  if (!answer.ok) throw new Error(`keyhole says ${answer.status} ${await answer.text()}`);
  let text = "";
  for await (const part of answer.body.pipeThrough(new TextDecoderStream())) {
    text += part;
    for (let end; (end = text.indexOf("\n\n")) >= 0; text = text.slice(end + 2)) {
      const [, event, data] = /^event: (\w+)\ndata: (.*)$/m.exec(text.slice(0, end)) ?? [];
      if (event === "box") boxes.push({ at: performance.now(), box: JSON.parse(data) });
    }
  }
}

async function until(what, true_, seconds) {
  for (const end = performance.now() + seconds * 1000; !true_(); await wait(20)) {
    if (performance.now() > end) throw new Error(`${what} takes too long`);
  }
}

const quiet = () => { const { box } = boxes.at(-1) ?? {}; return box?.glove && box.lamps.length === 3 && box.lamps.every((l) => l.state === "on") && (!box.run || box.run.done); };
const known = ({ id, on, state }) => ({ id, on, state });
const sorted = (lamps) => JSON.stringify(lamps.map(known).sort((a, b) => a.id < b.id ? -1 : 1));

async function record(what) {
  await until("rest", quiet, 30);
  const lamps = boxes.at(-1).box.lamps.map((l) => ({ ...known(l), version: "" }));
  let id;
  for (;;) {
    const answer = await fetch(`${keyhole}/box/${what}`, { method: "POST", headers: { Origin: site } });
    if (answer.ok) { ({ id } = await answer.json()); break; }
    const seconds = Number(answer.headers.get("Retry-After")) || 3;
    console.log(`${what}: ${(await answer.text()).trim()} (${seconds} s)`);
    // Argo CD takes five minutes between two that it has to undo.
    if (seconds > 330) throw new Error("that's too long for me");
    await wait(seconds * 1000);
  }

  const answers = [], mine = () => boxes.filter(({ box }) => box.run?.id === id), end = () => mine().find(({ box }) => box.run.done);
  const ask = async () => {
    const asked = performance.now();
    const lamp = await fetch(`${keyhole}/lamp`, { signal: AbortSignal.timeout(3000) }).then(async (r) => r.ok ? (await r.json()).lamp : null).catch(() => null);
    const now = performance.now();
    answers.push([now, lamp, Math.round(now - asked)]);
  };
  // Four times a second like the page, until somebody has answered after the end.
  const asking = setInterval(ask, 250);
  ask();
  await until(what, end, 100);
  await until("the first answer after it", () => answers.some(([at, lamp]) => lamp && at > end().at), 8);
  await wait(800);
  clearInterval(asking);

  const { box: { run } } = end(), start = mine()[0].at - mine()[0].box.run.ms;
  for (const { box } of mine()) {
    const shown = sorted(after(lamps, box.run.steps)), real = sorted(box.lamps);
    if (shown !== real) throw new Error(`${what}: after ${box.run.ms} ms, the page would show ${shown}, and it was ${real}`);
  }
  console.log(`${what}: ${run.steps.length} steps in ${run.ms} ms, ${mine().length} times compared, ${answers.length} questions, ${answers.filter(([, lamp]) => !lamp).length} without an answer`);
  return { ...site.includes("localhost") && { copy: true }, lamps, run, answers: answers.map(([at, lamp, took]) => [Math.round(at - start), lamp, took]).sort((a, b) => a[0] - b[0]) };
}

/** The file, with one line for each step, so that a change to it can be read. */
function written(recordings) {
  const text = order.filter((what) => recordings[what]).map((what) => {
    const { copy, lamps, run, answers } = recordings[what], { steps, ...rest } = run, list = (all, in_) => `[\n${all.map((one) => `${in_}${JSON.stringify(one)}`).join(",\n")}\n    ]`;
    return `  "${what}": {\n${copy ? '    "copy": true,\n' : ""}    "lamps": ${JSON.stringify(lamps)},\n    "run": ${JSON.stringify(rest).slice(0, -1)}, "steps": ${list(steps, "      ")}},\n    "answers": ${JSON.stringify(answers)}\n  }`;
  }).join(",\n");
  JSON.parse(`{${text}}`);
  return `{\n${text}\n}\n`;
}

const listening = listen().catch((error) => { if (!lines.signal.aborted) throw error; });
try {
  const recordings = JSON.parse(await readFile(file, "utf8").catch(() => "{}"));
  for (const what of chosen) {
    recordings[what] = await Promise.race([record(what), listening.then(() => { throw new Error("keyhole has hung up"); })]);
    await writeFile(file, written(recordings));
  }
} finally {
  lines.abort();
}
