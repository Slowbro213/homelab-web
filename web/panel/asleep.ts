// The apps that are switched off, and the keys that wake three of them.
import { isOld, type News } from "./connection.ts";
import { get, lampClass, say } from "./dom.ts";
import { line, nap, type Call, type Nap } from "./naps.ts";

const patience = 60_000;
// Only for development, where nothing real can be woken.
const instead = document.documentElement.dataset.wake;

type Card = { space: string; name: string; copies: number; visit: string; glass: HTMLElement[]; state: HTMLElement; key: HTMLButtonElement | null; now: Nap; call: Call | null };

const cards: Card[] = [...get("naps").querySelectorAll<HTMLElement>(".nap")].map((e) => ({
  space: e.dataset.space!, name: e.dataset.name!, copies: Number(e.dataset.copies), visit: e.dataset.visit ?? "",
  glass: [...e.querySelectorAll<HTMLElement>(".lamp")], state: e.querySelector(".state")!, key: e.querySelector("button"),
  now: nap(null, "", ""), call: null,
}));

export function show(news: News) {
  const parts = news.there && news.panel && !isOld(news, Date.now()) ? news.panel.parts : null;
  for (const card of cards) {
    const was = card.now.state;
    card.now = nap(parts, card.space, card.name);
    // Once it sleeps again, what somebody did before doesn't matter any more.
    if (card.call && card.call.from + patience < Date.now() && was === "on" && card.now.state === "asleep") card.call = null;
    draw(card);
  }
  const asleep = cards.filter((c) => c.now.state === "asleep").length;
  say(get("naps-count"), parts ? `${asleep} of these ${cards.length} are asleep right now.` : "");
}

function draw({ glass, now, call, state, key, visit }: Card) {
  const waking = call !== null && call.took === null && !call.failed;
  for (const [i, lamp] of glass.entries()) {
    const pod = now.pods[i], name = pod ? lampClass(pod.on, pod.state) : `lamp round${waking ? " starting" : ""}`;
    if (lamp.className !== name) lamp.className = name;
  }
  say(state, line(now, call, Date.now()));
  if (key) key.hidden = !visit || now.state !== "asleep" || waking || call?.took != null;
}

async function wake(card: Card) {
  const call: Call = card.call = { from: Date.now(), took: null, failed: false };
  const timer = setInterval(() => {
    // Whoever watches through keyhole may see it before the answer is here.
    draw(card);
  }, 100);
  try {
    // The address is a new one each time, or Cloudflare would answer from its memory.
    const address = instead ? `${instead}${card.name}` : `${card.visit}?wake=${Math.random().toString(36).slice(2, 10)}`;
    await fetch(address, { mode: "no-cors", credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(patience) });
    call.took = Date.now() - call.from;
  } catch {
    call.failed = true;
  }
  clearInterval(timer);
  draw(card);
}

for (const card of cards) card.key?.addEventListener("click", () => void wake(card));
