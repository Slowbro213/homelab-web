// The apps that are switched off until somebody needs them, and the buttons that wake three of them.
import { isOld } from "../live/connection.ts";
import type { Homelab } from "../live/homelab.ts";
import { line, nap, type Call, type Nap } from "../live/naps.ts";
import { all, say } from "./dom.ts";

const patience = 60_000;
// Only while the page is being made, because nothing real may be woken then.
const instead = document.documentElement.dataset.wake;

type App = { e: HTMLElement; space: string; name: string; visit: string; state: HTMLElement; key: HTMLButtonElement | null; now: Nap; call: Call | null };

export function begin(homelab: Homelab) {
  const apps: App[] = all(".nap").map((e) => ({
    e, space: e.dataset.space!, name: e.dataset.name!, visit: e.dataset.visit ?? "", state: e.querySelector(".state")!, key: e.querySelector("button"), now: nap(null, "", ""), call: null,
  }));
  homelab.hear((news) => {
    const parts = news.there && news.panel && !isOld(news, Date.now()) ? news.panel.parts : null;
    for (const app of apps) {
      const was = app.now.state;
      app.now = nap(parts, app.space, app.name);
      // Once it sleeps again, what somebody did before doesn't matter any more.
      if (app.call && app.call.from + patience < Date.now() && was === "on" && app.now.state === "asleep") app.call = null;
      draw(app);
    }
  });
  for (const app of apps) app.key?.addEventListener("click", () => void wake(app));
}

function draw({ e, now, call, state, key }: App) {
  const waking = call !== null && call.took === null && !call.failed;
  e.dataset.state = waking ? "starting" : call?.took != null ? "on" : now.state;
  say(state, line(now, call, Date.now()));
  if (key) key.hidden = now.state !== "asleep" || waking || call?.took != null;
}

async function wake(app: App) {
  const call: Call = app.call = { from: Date.now(), took: null, failed: false };
  const timer = setInterval(() => draw(app), 100);
  try {
    // The address is a new one each time, or Cloudflare would answer from its memory.
    const address = instead ? `${instead}${app.name}` : `${app.visit}?wake=${Math.random().toString(36).slice(2, 10)}`;
    await fetch(address, { mode: "no-cors", credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(patience) });
    call.took = Date.now() - call.from;
  } catch {
    call.failed = true;
  }
  clearInterval(timer);
  draw(app);
}
