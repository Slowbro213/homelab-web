// Plays an entry of the log book on the wall of alarms.
import { calm, get, whileSeen } from "./dom.ts";

const pause = 1900;
const book = get("book"), windows = [...get("alarms").children] as HTMLElement[], test = get<HTMLButtonElement>("lamp-test");
const pages = [...book.querySelectorAll("details")];
let turn = 0;

function paint(rang: string[], missed: string[]) {
  for (const w of windows) {
    const id = w.id.replace("alarm-", ""), state = rang.includes(id) ? "alarm lit" : missed.includes(id) ? "missed" : "";
    w.className = `window ${state}`;
    w.querySelector("span")!.textContent = state === "missed" ? "stayed dark" : state ? "went off" : "";
  }
}

const words = (text = "") => text.split(" ").filter(Boolean);
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function play(page: HTMLDetailsElement) {
  const mine = ++turn, steps = [...page.querySelectorAll<HTMLElement>(".steps li")], missed = new Set<string>();
  let rang: string[] = [];
  paint([], []);
  for (const step of book.querySelectorAll(".now")) step.classList.remove("now");
  for (const [i, step] of steps.entries()) {
    rang = words(step.dataset.rang);
    for (const id of words(step.dataset.dark)) missed.add(id);
    paint(rang, [...missed]);
    if (calm.matches) continue;
    steps[i - 1]?.classList.remove("now");
    step.classList.add("now");
    await wait(pause);
    if (mine !== turn) return;
  }
  steps.at(-1)?.classList.remove("now");
  // What went off stays on the wall, so that it can still be read.
  paint(steps.flatMap((s) => words(s.dataset.rang)), [...missed]);
}

for (const page of pages) page.addEventListener("toggle", () => { if (page.open) void play(page); });

let begun = false;
whileSeen(get("alarms"), (seen) => {
  const open = pages.find((p) => p.open);
  if (!seen || begun || !open) return;
  begun = true;
  void play(open);
});

test.hidden = false;
test.addEventListener("click", async () => {
  const mine = ++turn;
  for (const w of windows) w.className = "window lit";
  await wait(900);
  if (mine !== turn) return;
  const open = pages.find((p) => p.open);
  if (open) void play(open); else paint([], []);
});
