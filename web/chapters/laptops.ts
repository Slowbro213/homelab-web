// How busy the two laptops are, now and in the last 24 hours.
import { curve, flow, nearest } from "../live/chart.ts";
import { isOld } from "../live/connection.ts";
import type { Homelab } from "../live/homelab.ts";
import { span } from "../live/pods.ts";
import type { Day, Machine } from "../live/protocol.ts";
import { all, say } from "./dom.ts";
import type { Stage } from "./stage.ts";

const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Tirane", hour: "2-digit", minute: "2-digit" });
const width = 96, height = 30;
/** What can be measured, its unit, and the values between which its curve is drawn. */
const measures = { cpu: ["%", 0, 100], memory: ["%", 0, 100], temperature: [" °C", 20, 100], disk: ["%", 0, 100] } as const;
type Measure = keyof typeof measures;

export function begin(homelab: Homelab, stage: Stage) {
  let day: Day | null = null;
  const tiles = all(".machine [data-measure]").map((e) => ({
    machine: e.closest<HTMLElement>("[data-machine]")!.dataset.machine!, measure: e.dataset.measure as Measure, at: null as number | null,
    value: e.querySelector("b")!, note: e.querySelector("span")!, usual: e.querySelector("span")!.textContent!, chart: e.querySelector("svg"),
  }));
  const texts = all(".machine .now");
  const nobody = () => !homelab.news.panel || isOld(homelab.news, Date.now());
  const find = (name: string) => nobody() ? undefined : homelab.news.panel!.machines.find((m) => m.name === name);

  const show = (tile: (typeof tiles)[number]) => {
    const { machine, measure, at, value, note, usual, chart } = tile, [unit, low, high] = measures[measure];
    const past = measure === "disk" ? undefined : day?.machines.find((m) => m.name === machine)?.[measure], then = at === null ? null : past?.[at] ?? null;
    const now = at === null ? find(machine)?.[measure] ?? null : then;
    say(value, now === null ? "?" : `${now}${unit}`);
    say(note, at === null || !day ? usual : `at ${clock.format((day.start + at * day.step) * 1000)}`);
    if (!chart) return;
    const x = (i: number) => i / ((past?.length ?? 2) - 1) * width, y = (v: number) => height - (Math.max(low, Math.min(high, v)) - low) / (high - low) * height;
    const [line, mark] = chart.querySelectorAll("path");
    line!.setAttribute("d", past ? curve(past, x, y) : "");
    mark!.setAttribute("d", at === null ? "" : `M${x(at)} -3V${height + 3}`);
  };

  for (const tile of tiles) {
    const { chart, machine, measure } = tile;
    if (!chart || measure === "disk") continue;
    const to = (e: PointerEvent) => {
      const past = day?.machines.find((m) => m.name === machine)?.[measure];
      if (!past || e.pointerType !== "mouse" && !e.buttons) return;
      const box = chart.getBoundingClientRect();
      tile.at = nearest(e.clientX, box.left, box.right, past.length);
      show(tile);
    };
    const away = () => { tile.at = null; show(tile); };
    chart.addEventListener("pointerdown", to);
    chart.addEventListener("pointermove", to);
    for (const event of ["pointerleave", "pointercancel", "pointerup"] as const) chart.addEventListener(event, (e) => { if (event !== "pointerup" || e.pointerType !== "mouse") away(); });
  }

  const tell = () => {
    for (const tile of tiles) if (tile.at === null) show(tile);
    for (const text of texts) {
      const name = text.closest<HTMLElement>("[data-machine]")!.dataset.machine!, m = find(name);
      say(text, m ? describe(m, homelab.news.panel!.now, day !== null) : homelab.news.there === null ? "" : "I can't tell how it's doing right now.");
    }
  };
  homelab.hear(tell);
  // The curves are only fetched by those who get this far.
  stage.moved.push((here) => {
    if (here === "closed" || here === "cachyos" || here === "tux") void homelab.day().then((d) => { day = d; tell(); });
  });
}

export function describe(m: Machine, now: number, curves: boolean): string {
  if (m.up === false) return "It's off, or it can't be reached. Everything that can run on the other laptop has moved there.";
  return [
    curves ? "The curves show the last 24 hours." : "",
    m.boot === null ? "" : `It's been on for ${span(now - m.boot)}${m.battery === null || m.plugged === null ? "" : m.plugged ? `, plugged in, with its battery at ${m.battery}%` : `. It isn't plugged in, and its battery is at ${m.battery}%`}.`,
    m.in === null || m.out === null ? "" : `${flow(m.in)} come in every second, and ${flow(m.out)} go out.`,
  ].filter(Boolean).join(" ");
}
