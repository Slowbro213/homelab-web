// How a request gets in, one stop after the other. All of them are real, and only slower in the drawing.
import type { Homelab } from "../live/homelab.ts";
import { airport, middle, ms, slower, story, times, took, type Trip } from "../live/trip.ts";
import { all, calm, get, say } from "./dom.ts";
import { Journey, type Stop } from "./journey.ts";
import type { Stage } from "./stage.ts";

/** How long one needs to read what's in the drawing, and what's in the text beside it. */
const glance = 1650, read = 2900, back = 1500;
/** How long an answer may take: enough to wake an app up, or only a moment while my homelab seems to be off anyway. */
const patience = 60_000, hope = 4000;
// Only while the page is being made, because nobody real may be woken then.
const instead = document.documentElement.dataset.wake;

async function ask(address: string): Promise<{ took: number; text: string } | null> {
  const start = performance.now();
  try {
    const answer = await fetch(address, { cache: "no-store", signal: AbortSignal.timeout(hope) }), text = await answer.text();
    return answer.ok ? { took: performance.now() - start, text } : null;
  } catch {
    return null;
  }
}

/** Measures the way of the only request whose answer the page may read. */
async function measure(lamps: string, on: () => boolean): Promise<Trip> {
  const near: number[] = [], whole: number[] = [], trip: Trip = { colo: "", near: null, all: null, lamp: "", on: "" };
  // The first two open the line, so they don't count.
  for (let i = 0; i <= times && on(); i++) {
    const edge = await ask("/cdn-cgi/trace"), home = await ask(lamps), colo = edge ? airport(edge.text) : "";
    if (colo) trip.colo = colo;
    if (edge && colo && i) near.push(edge.took);
    try {
      const it = JSON.parse(home?.text ?? "") as { lamp?: unknown; on?: unknown };
      if (typeof it.lamp === "string" && typeof it.on === "string") [trip.lamp, trip.on] = [it.lamp, it.on];
      if (trip.lamp && i) whole.push(home!.took);
    } catch { /* that was nobody from the glass box */ }
    if (i && !whole.length) break;
  }
  if (near.length) trip.near = middle(near);
  if (whole.length) trip.all = middle(whole);
  return trip;
}

/** Asks one of the other websites. The page may not read what it answers, but it can tell when it does. */
async function visit({ request, visit }: DOMStringMap, patience: number): Promise<number | null> {
  const start = performance.now();
  try {
    await fetch(instead ? instead + request : visit!, { mode: "no-cors", credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(patience) });
    return performance.now() - start;
  } catch {
    return null;
  }
}

const pause = (ms: number) => new Promise((over) => setTimeout(over, ms));

export function begin(homelab: Homelab, stage: Stage) {
  const keys = all<HTMLButtonElement>("#requests button"), forks = all("#forks > *"), common = all("#way li"), ruler = get("ruler");
  let chosen = 0, journey: Journey | null = null, turn = 0, lamp = "";
  /** Whether somebody has pressed something here, and the drawing may still be about another chapter. */
  let pressed = false;

  // ---- the stops ----

  const lines = () => [...common, ...all("li", forks[chosen]!)];
  const place = (at: string, pod?: string) => () => at === "glovebox" && stage.model.place(lamp) ? lamp : at.startsWith("cloud-") ? at : stage.pod(at, pod);
  /** The first stop is the visitor, and the others are the lines of the text. The last line is about the way back. */
  const stops = (n = chosen): Stop[] => [{ at: () => "you", past: null, name: "You", does: "" }, ...[...common, ...all("li", forks[n]!)].slice(0, -1).map(({ dataset: { at = "", pod, past, pastPod, name = "", does = "" } }): Stop => ({
    at: place(at, pod), past: past ? place(past, pastPod) : null, name, does: at === "traefik" ? keys[n]!.dataset.finds! : does,
  }))];
  const mark = (now: number) => { for (const [i, line] of lines().entries()) line.toggleAttribute("data-now", i === now); };
  const end = () => { turn++; journey?.end(); journey = null; pressed = false; mark(-1); };
  const press = () => { end(); pressed = true; stage.reach("request"); };

  /** Shows the whole way of a request, before anything goes there. */
  const show = () => {
    stage.passes(lines().map((l) => l.dataset.at!));
    if (stage.here === "request") journey ??= new Journey(stage, stops());
  };
  const choose = (n: number) => {
    end();
    chosen = n;
    for (const [i, key] of keys.entries()) key.setAttribute("aria-pressed", `${i === n}`);
    for (const [i, fork] of forks.entries()) fork.toggleAttribute("data-chosen", i === n);
    show();
  };

  // ---- a real request ----

  const nobody = (): [string, string] => ["No answer", off() ? "My homelab seems to be off" : "Nobody there right now"];
  const off = () => homelab.news.there === false;
  /** How far one gets while nobody answers: to Cloudflare, or into my home. */
  const reach = () => off() ? 1 : 3;

  /** Shows how much of it was the way to Cloudflare, and how much the way from there. */
  const split = ({ near, all }: Trip) => {
    ruler.hidden = near === null || all === null || near >= all;
    if (!ruler.hidden) for (const [i, time] of [near!, all! - near!].entries()) {
      const part = ruler.children[i] as HTMLElement;
      part.style.setProperty("--long", time.toFixed(1));
      say(part, ms(time));
    }
  };

  const send = async (n: number) => {
    choose(n);
    press();
    const list = lines(), [result, slow] = list.at(-1)!.querySelectorAll(".took span") as unknown as [HTMLElement, HTMLElement], { dataset } = keys[n]!, began = performance.now();
    let follow = true;
    // Whoever scrolls by themselves wants to look at something else.
    for (const event of ["wheel", "touchmove"] as const) addEventListener(event, () => { follow = false; }, { once: true, passive: true });
    const at = (i: number) => { mark(i); if (follow) list[i]!.scrollIntoView({ block: "nearest" }); };
    say(result, "");
    say(slow, "");
    if (!n) ruler.hidden = true;
    lamp = "";
    const trip = journey = new Journey(stage, stops());
    /** What has come back. `ms` stays open until something has, and it's `null` if nothing ever does. */
    const got: { trip: Trip | null; ms: number | null | undefined } = { trip: null, ms: undefined };
    const work = (n ? visit(dataset, off() ? hope : patience).then((ms) => { got.ms = off() ? null : ms; })
      : measure(homelab.lamp, () => trip.on).then((it) => { got.trip = it; got.ms = it.all; })).then(() => {
      if (!trip.on) return;
      // The answer has been here for a while when the drawing is still on its way.
      say(result, got.trip ? story(got.trip) : got.ms ? `The answer was here after ${took(got.ms)}.` : "There was no answer.");
      if (got.trip) split(got.trip);
    });
    trip.say("You", n ? new URL(dataset.visit!).host : "Who's there?");
    if (!await trip.stay(glance)) return;
    for (const [i, line] of list.slice(0, -1).entries()) {
      // Only the answer says who's at the end, or whether my home is there at all.
      if (i >= (off() ? reach() : list.length - 2)) await work;
      if (!trip.on) return;
      // The line in the text stays at the last one who has seen it.
      if (got.ms === null && i >= reach()) return trip.lose(...nobody());
      if (got.trip) { ({ lamp } = got.trip); trip.look(); }
      at(i);
      if (!await trip.to(i + 1, line.dataset.at === "glovebox" ? `That's me, ${lamp} on ${got.trip!.on}` : undefined) || !await trip.stay(read)) return;
      // Whoever sleeps takes a while.
      if (line.dataset.at === "alarm-clock") for (const from = performance.now(); got.ms === undefined && trip.on; await pause(100)) trip.say(line.dataset.name!, `Waking it up, for ${((performance.now() - from) / 1000).toFixed(1)} s`);
    }
    await work;
    if (!trip.on) return;
    at(list.length - 1);
    if (await trip.to(0, `${took(got.ms!)} there and back`, back) && !calm.matches) say(slow, slower(performance.now() - began, got.ms!));
  };
  for (const [n, key] of keys.entries()) key.addEventListener("click", () => void send(n));

  // One can also take them one by one.
  for (const line of [...common, ...forks.flatMap((f) => all("li", f))]) line.querySelector("button")!.addEventListener("click", () => {
    const list = lines(), i = list.indexOf(line), { trip } = stage.model;
    press();
    journey = new Journey(stage, stops(), trip?.lost ? null : trip);
    mark(i);
    void (i === list.length - 1 ? journey.to(0, "That's all of it") : journey.to(i + 1));
  });

  // ---- where the drawing is about all of it ----

  /** One question after another goes all the way, and says what happens to it. */
  const wander = async () => {
    const mine = turn;
    for (let rest = 2700; ; rest = lamp ? 1500 : 6000) {
      await pause(rest);
      while (document.hidden) await pause(1000);
      if (mine !== turn) return;
      const answer = await homelab.who();
      if (mine !== turn) return;
      lamp = answer.lamp ?? "";
      const trip = journey = new Journey(stage, stops(0)), last = lamp ? 4 : reach();
      trip.say("You", "Who's there?");
      for (let i = 1; i <= last; i++) if (!await trip.stay(glance) || !await trip.to(i, i === 4 ? `That's me, ${lamp} on ${answer.on}` : undefined)) return;
      if (!await trip.stay(glance)) return;
      if (lamp) { if (!await trip.to(0, `${took(answer.ms)} there and back`, back)) return; } else trip.lose(...nobody());
      if (!await trip.stay(read)) return;
      trip.end();
    }
  };

  stage.moved.push((here) => {
    if (here === "request" && pressed) return;
    end();
    if (here === "request") show();
    // Whoever asked for less motion can read about it in its own chapter.
    if ((here === "start" || here === "all") && !calm.matches) void wander();
  });
  // Who's there may change on the way.
  homelab.hear(() => { if (journey?.on) journey.look(); });
  show();
}
