// Breaks the three and writes down what happens, for visitors who come while the homelab
// is off. Whoever looks at the page in the meantime sees it, too.
//
//   node dev/record.mjs one all        on the copy that copy.sh made
//   node dev/record.mjs log            only the newest lines from the logs, and nothing breaks
//   SITE=https://homelab.thanaspapa.com KEYHOLE=https://keyhole.thanaspapa.com node dev/record.mjs one all new bad drift log
//
// The runs go into web/live/recordings.json, and what the logs say goes into web/live/lines.json.
// The others in there stay as they are. Read the lines before you put them online.
import { readFile, writeFile } from "node:fs/promises";
import { around } from "../web/live/logs.ts";
import { after } from "../web/live/replay.ts";

const site = process.env.SITE ?? "http://homelab.localhost:8089", keyhole = process.env.KEYHOLE ?? "http://keyhole.localhost:8088";
const [file, logs] = ["recordings", "lines"].map((name) => new URL(`../web/live/${name}.json`, import.meta.url));
const order = ["one", "all", "new", "bad", "drift"], chosen = process.argv.slice(2);
if (!chosen.length || chosen.some((what) => !order.includes(what) && what !== "log")) throw new Error(`Say which ones: ${order.join(", ")}, log`);

const wait = (ms) => new Promise((go) => setTimeout(go, ms));
const boxes = []; // everything that keyhole has said about the lamps, and when
const told = new Map(); // what glove has told about each run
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
      if (event === "words") { const { run, lines } = JSON.parse(data); told.set(run, lines); }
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
  // Kubernetes needs a moment to say everything, and Loki and lookout even longer.
  await wait(12_000);
  const ours = told.get(id) ?? [], wish = ours.find((l) => l.kind === "glove.wish");
  if (!wish) throw new Error(`${what}: glove hasn't told anything about it`);
  const words = [...ours, ...around((await log()).lines, run, wish.at)].sort((a, b) => a.at - b.at), copy = site.includes("localhost") && { copy: true };
  return { words: { ...copy, lines: words }, ...copy, lamps, run, answers: answers.map(([at, lamp, took]) => [Math.round(at - start), lamp, took]).sort((a, b) => a[0] - b[0]) };
}

/** The newest lines that there are. */
async function log() {
  const answer = await fetch(`${keyhole}/log`, { headers: { Origin: site } });
  if (!answer.ok) throw new Error(`keyhole says ${answer.status} ${await answer.text()}`);
  const { now, age, lines, pretend } = await answer.json();
  return { at: (now - (age ?? 0)) * 1000, lines, pretend };
}

/** What the logs say, with one line for each of theirs. */
function said({ log: { at, lines }, words }) {
  const list = (all, in_) => all.length ? `[\n${all.map((one) => `${in_}  ${JSON.stringify(one)}`).join(",\n")}\n${in_}]` : "[]";
  const text = order.filter((what) => words[what]).map((what) => `\n    "${what}": { ${words[what].copy ? '"copy": true, ' : ""}"lines": ${list(words[what].lines, "    ")} }`).join(",");
  return `{\n  "log": { "at": ${at}, "lines": ${list(lines, "  ")} },\n  "words": {${text}${text && "\n  "}}\n}\n`;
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

const kept = JSON.parse(await readFile(logs, "utf8").catch(() => '{"log":{"at":0,"lines":[]},"words":{}}'));
const listening = listen().catch((error) => { if (!lines.signal.aborted) throw error; });
try {
  const recordings = JSON.parse(await readFile(file, "utf8").catch(() => "{}"));
  for (const what of chosen) {
    if (what === "log") {
      const { at, lines, pretend } = await log();
      // Everybody is told that these are real.
      if (pretend || !lines.length) throw new Error("there are no real lines here");
      kept.log = { at, lines };
      console.log(`log: ${lines.length} lines`);
    } else {
      const { words, ...recording } = await Promise.race([record(what), listening.then(() => { throw new Error("keyhole has hung up"); })]);
      recordings[what] = recording;
      kept.words[what] = words;
      await writeFile(file, written(recordings));
    }
    await writeFile(logs, said(kept));
  }
} finally {
  lines.abort();
}
