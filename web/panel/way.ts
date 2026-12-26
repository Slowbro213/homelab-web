// How a request gets here, and how long that takes.
import { calm, get, lampClass, say, whileSeen } from "./dom.ts";
import { airport, middle, ms, story, times, type Trip } from "./trip.ts";

const slower = 40;

export function begin() {
  const route = get("route"), again = get<HTMLButtonElement>("ask-again"), took = get("took"), ruler = get("ruler");
  const lamps = [...get("stations").querySelectorAll<HTMLElement>(".lamp")];

  const ask = async (address: string): Promise<{ took: number; text: string } | null> => {
    const start = performance.now();
    try {
      const answer = await fetch(address, { cache: "no-store", signal: AbortSignal.timeout(4000) });
      const text = await answer.text();
      return answer.ok ? { took: performance.now() - start, text } : null;
    } catch {
      return null;
    }
  };

  say(took, "Your browser measures this once you're here.");
  const go = async () => {
    again.disabled = true;
    say(took, "Asking.");
    const near: number[] = [], all: number[] = [], trip: Trip = { colo: "", near: null, all: null, lamp: "", on: "" };
    // The first two open the line, so they don't count.
    for (let i = 0; i <= times; i++) {
      const edge = await ask("/cdn-cgi/trace"), home = await ask("/lamp");
      const colo = edge ? airport(edge.text) : "";
      if (colo) trip.colo = colo;
      if (i === 0) continue;
      if (edge && colo) near.push(edge.took);
      if (!home) continue;
      try {
        const { lamp, on } = JSON.parse(home.text) as { lamp: string; on: string };
        if (typeof lamp !== "string") continue;
        [trip.lamp, trip.on] = [lamp, on];
        all.push(home.took);
      } catch { /* that wasn't a lamp */ }
    }
    if (near.length) trip.near = middle(near);
    if (all.length) trip.all = middle(all);
    await show(trip);
    again.disabled = false;
  };

  const show = async (trip: Trip) => {
    const reached = trip.all !== null ? 5 : trip.near !== null ? 2 : 1;
    say(get("colo"), trip.colo);
    say(get("answered"), trip.lamp ? `${trip.lamp} on ${trip.on}` : "");
    for (const [i, lamp] of lamps.entries()) lamp.className = i === 0 ? "lamp round on" : i === 4 ? lampClass(trip.on || "cachyos", "") : "lamp round";
    const light = (i: number) => lamps[i]!.classList.add("on");
    const split = trip.near !== null && trip.all !== null && trip.near < trip.all;
    ruler.classList.toggle("empty", !split);
    if (split) {
      get("ruler-near").style.setProperty("flex", `${trip.near} 1 0`);
      get("ruler-far").style.setProperty("flex", `${trip.all! - trip.near!} 1 0`);
      say(get("ruler-near"), ms(trip.near!));
      say(get("ruler-far"), ms(trip.all! - trip.near!));
    }
    say(took, story(trip));
    if (calm.matches || reached < 5) {
      for (let i = 1; i < reached; i++) light(i);
      return;
    }
    // The same way in slow motion: there, and back.
    const near = Math.min(700, Math.max(250, (trip.near ?? trip.all! / 3) / 2 * slower)), far = Math.min(1600, Math.max(500, (trip.all! - (trip.near ?? 0)) / 2 * slower));
    const way = near + far, turn = near / way, box = route.getBoundingClientRect();
    const spot = (i: number, offset: number) => {
      const { left, top, width, height } = lamps[i]!.getBoundingClientRect();
      return { translate: `${left - box.left + width / 2}px ${top - box.top + height / 2}px`, opacity: 1, offset };
    };
    const run = get("pulse").animate([spot(0, 0), spot(1, turn / 2), spot(4, 0.5), spot(1, 1 - turn / 2), spot(0, 1)], { duration: 2 * way });
    setTimeout(() => light(1), near);
    setTimeout(() => light(2), near + far / 3);
    setTimeout(() => light(3), near + far * 2 / 3);
    setTimeout(() => light(4), way);
    await run.finished.catch(() => {});
  };

  let asked = false;
  whileSeen(route, (seen) => {
    if (seen && !asked) { asked = true; void go(); }
  });
  again.addEventListener("click", () => void go());
}
