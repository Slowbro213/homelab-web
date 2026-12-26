// Shows a request to the guards, and lights up their windows.
import type { News } from "./connection.ts";
import { calm, get, make } from "./dom.ts";
import { read, type Verdict } from "./protocol.ts";
import { path, summary, windows } from "./verdict.ts";
import { many } from "./words.ts";

const form = get<HTMLFormElement>("wishes"), key = form.querySelector("button")!, panes = [...get("windows").children] as HTMLElement[], text = get("verdict");
const ways = Number(form.dataset.ways), tried = new Set<string>();

let address = "", busy = false, there = false, turn = 0;

export function connect(keyhole: string) {
  address = keyhole;
}

export function show(news: News) {
  there = news.there === true && news.box?.glove === true;
}

const on = () => [...form.querySelectorAll<HTMLInputElement>("input:checked")].map((i) => i.value);

function clear(message: string) {
  turn++;
  for (const pane of panes) {
    pane.className = "window";
    pane.querySelector("span")!.textContent = "";
  }
  text.replaceChildren(make("p", "", message));
}

form.addEventListener("change", () => clear("The guards haven't seen this one yet."));

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy) return;
  if (!there) return clear("I can't reach the guards right now.");
  busy = true;
  key.setAttribute("aria-disabled", "true");
  const wish = path(on());
  clear("They're looking at it.");
  const mine = turn;
  let verdict: Verdict | null = null, message = "That didn't get through to my homelab.";
  try {
    const answer = await fetch(`${address}/gate/${wish}`, { method: "POST", signal: AbortSignal.timeout(15_000) });
    const said = await answer.text();
    if (answer.ok) verdict = read<Verdict>(said); else message = said.trim().slice(0, 200) || message;
  } catch { /* the message is already there */ }
  if (mine === turn) {
    if (verdict) await tell(verdict, wish, mine); else clear(message);
  }
  busy = false;
  key.removeAttribute("aria-disabled");
});

async function tell(verdict: Verdict, wish: string, mine: number) {
  tried.add(wish);
  for (const [i, { lit, red, text }] of windows(verdict).entries()) {
    if (!calm.matches && lit) await new Promise((done) => setTimeout(done, 260));
    if (mine !== turn) return;
    panes[i]!.className = `window ${red ? "alarm" : ""} ${lit ? "lit" : ""}`;
    panes[i]!.querySelector("span")!.textContent = text;
  }
  const reasons = make("ul", "", ...verdict.reasons.map((r) => make("li", "", make("b", "", r.rule), r.text)));
  text.replaceChildren(make("p", "", summary(verdict)), ...(verdict.reasons.length ? [reasons] : []), make("p", "", `You've tried ${many(tried.size, "way")} out of ${ways}.`));
}
