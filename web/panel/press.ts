// The selector, the cover and the button.
import type { News } from "./connection.ts";
import { get, say } from "./dom.ts";
import type { Experiment } from "./protocol.ts";
import { button, names } from "./words.ts";

const guard = get("guard"), press = get<HTMLButtonElement>("press"), label = get("press-text"), title = get("ready"), text = get("what");
const selector = get("selector"), lamps = get("sockets");
const closeAfter = 9000;

let news: News = { there: null, panel: null, looked: null, ahead: 0, box: null, boxAt: 0, here: null, crowded: false };
let address = "", mine: number | null = null, sending = false;
let play: (what: Experiment) => void;
let refused: { text: string; until: number } | null = null;
let closing: ReturnType<typeof setTimeout> | undefined;

export function connect(keyhole: string, playRecording: (what: Experiment) => void) {
  address = keyhole;
  play = playRecording;
  setInterval(update, 500);
}

/** Whether a run is the one this visitor has started. */
export function isMine(id: number): boolean {
  return id === mine;
}

export function show(now: News) {
  news = now;
  update();
}

function chosen(): Experiment {
  return selector.querySelector<HTMLInputElement>("input:checked")!.value as Experiment;
}

function now() {
  if (refused && Date.now() > refused.until) refused = null;
  if (refused) return { can: false, title: "Not now", text: refused.text };
  if (sending) return { can: false, title: "Working", text: "The button is down." };
  return button(news, chosen(), mine, Date.now());
}

function update() {
  const state = now();
  say(title, state.title);
  say(text, state.text);
  press.setAttribute("aria-disabled", `${!state.can}`);
  guard.classList.toggle("ready", state.can);
  if (!state.can && !sending && guard.classList.contains("open") && closing === undefined) cover(false);
  const action = news.there === false ? "Play the recording" : "Press the red button";
  say(label, guard.classList.contains("open") ? `${action}: ${names[chosen()].toLowerCase()}` : "Lift the cover off the red button");
}

function cover(open: boolean) {
  clearTimeout(closing);
  closing = open ? setTimeout(() => cover(false), closeAfter) : undefined;
  guard.classList.toggle("open", open);
  update();
}

/** On a phone, the lamps are out of sight by now, and whoever pressed wants to see them. */
function look() {
  const { top, bottom } = lamps.getBoundingClientRect();
  if (top < 0 || bottom > innerHeight) lamps.closest("section")!.scrollIntoView();
}

press.addEventListener("click", async () => {
  if (!now().can) {
    guard.animate({ translate: ["0", "-3px", "3px", "-2px", "0"] }, { duration: 180 });
    return;
  }
  if (!guard.classList.contains("open")) return cover(true);
  press.classList.add("down");
  clearTimeout(closing);
  closing = setTimeout(() => cover(false), 1200);
  if (news.there === false) {
    setTimeout(() => press.classList.remove("down"), 250);
    look();
    return play(chosen());
  }
  sending = true;
  try {
    const answer = await fetch(`${address}/box/${chosen()}`, { method: "POST", signal: AbortSignal.timeout(15_000) });
    if (answer.ok) {
      mine = (await answer.json() as { id: number }).id;
      look();
    } else {
      const wait = Number(answer.headers.get("Retry-After")) || 5;
      refused = { text: (await answer.text()).trim().slice(0, 200), until: Date.now() + Math.min(wait, 30) * 1000 };
    }
  } catch {
    refused = { text: "That didn't get through to my homelab.", until: Date.now() + 5000 };
  }
  sending = false;
  press.classList.remove("down");
  update();
});

press.addEventListener("keydown", (e) => { if (e.key === "Escape") cover(false); });
selector.addEventListener("change", () => { refused = null; update(); });
