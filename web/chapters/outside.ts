// How long a request takes to my home and back, as measured by the visitor's own browser.
import type { Homelab } from "../live/homelab.ts";
import { airport, middle, ms, story, times, type Trip } from "../live/trip.ts";
import { all, get, say } from "./dom.ts";
import type { Stage } from "./stage.ts";

type Answer = { took: number; text: string };

async function ask(address: string): Promise<Answer | null> {
  const start = performance.now();
  try {
    const answer = await fetch(address, { cache: "no-store", signal: AbortSignal.timeout(4000) }), text = await answer.text();
    return answer.ok ? { took: performance.now() - start, text } : null;
  } catch {
    return null;
  }
}

export function begin(_: Homelab, stage: Stage) {
  const key = get<HTMLButtonElement>("measure"), took = get("took"), ruler = get("ruler"), [toCloud, toHome] = all("span", ruler);
  const measure = async () => {
    const near: number[] = [], whole: number[] = [], trip: Trip = { colo: "", near: null, all: null, lamp: "", on: "" };
    // The first two open the line, so they don't count.
    for (let i = 0; i <= times; i++) {
      const edge = await ask("/cdn-cgi/trace"), home = await ask("/lamp"), colo = edge ? airport(edge.text) : "";
      if (colo) trip.colo = colo;
      if (i === 0) continue;
      if (edge && colo) near.push(edge.took);
      try {
        const { lamp, on } = JSON.parse(home?.text ?? "") as { lamp?: unknown; on?: unknown };
        if (!home || typeof lamp !== "string" || typeof on !== "string") continue;
        [trip.lamp, trip.on] = [lamp, on];
        whole.push(home.took);
      } catch { continue; /* that was nobody from the glass box */ }
      if (stage.here === "cloudflare") stage.send({ path: stage.way(trip.lamp), lasts: 700, kind: "question", back: true });
    }
    if (near.length) trip.near = middle(near);
    if (whole.length) trip.all = middle(whole);
    return trip;
  };
  key.addEventListener("click", async () => {
    if (key.ariaDisabled === "true") return;
    key.setAttribute("aria-disabled", "true");
    say(took, "Asking.");
    const trip = await measure(), split = trip.near !== null && trip.all !== null && trip.near < trip.all;
    ruler.toggleAttribute("data-empty", !split);
    for (const [part, time] of [[toCloud!, split ? trip.near! : 1], [toHome!, split ? trip.all! - trip.near! : 1]] as const) {
      part.style.setProperty("--long", time.toFixed(1));
      say(part, split ? ms(time) : "");
    }
    say(took, story(trip));
    say(key, "Again");
    key.removeAttribute("aria-disabled");
  });
}
