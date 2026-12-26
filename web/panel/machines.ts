// The two laptops: their meters, and what they did in the last 24 hours.
import { curve, flow, hours, nearest } from "./chart.ts";
import { isOld, type News } from "./connection.ts";
import { get, make, say, whileSeen } from "./dom.ts";
import { roll } from "./drums.ts";
import { span } from "./pods.ts";
import { read, type Day, type Machine } from "./protocol.ts";

const measures = ["cpu", "memory", "disk", "temperature"] as const;
const names = [...document.querySelectorAll<HTMLElement>(".machine")].map((e) => e.dataset.machine!);
const nobody: Omit<Machine, "name" | "role"> = { up: null, cpu: null, memory: null, temperature: null, disk: null, battery: null, plugged: null, boot: null, diskHours: null, in: null, out: null };

export function show(news: News) {
  const good = news.there === true && !isOld(news, Date.now()) && news.panel;
  for (const name of names) {
    const now = good ? news.panel!.machines.find((m) => m.name === name) ?? nobody : nobody;
    for (const measure of measures) needle(get(`${name}-${measure}`), now[measure]);
    roll(get(`${name}-hours`), now.diskHours);
    get(`${name}-lamp`).className = `lamp ${name === "cachyos" ? "round" : "square"} ${now.up ? "on" : now.up === false ? "trouble on" : ""}`;
    say(get(`${name}-now`), now === nobody ? "Nobody can say how it's doing." : tell(now, news.panel!.now));
  }
}

function needle(meter: HTMLElement, value: number | null) {
  const from = Number(meter.ariaValueMin), to = Number(meter.ariaValueMax), unit = meter.dataset.unit!;
  const text = value === null ? "–" : unit === "%" ? `${value}%` : `${value} ${unit}`;
  say(meter.querySelector("b")!, text);
  meter.setAttribute("aria-valuetext", value === null ? "unknown" : text);
  if (value === null) meter.removeAttribute("aria-valuenow"); else meter.setAttribute("aria-valuenow", `${value}`);
  // Without a value it rests a little below its scale, like a meter that has no power.
  const at = value === null ? -.065 : Math.max(0, Math.min(1, (value - from) / (to - from)));
  meter.querySelector("i")!.style.setProperty("--at", at.toFixed(3));
}

export function tell(m: Omit<Machine, "name" | "role">, now: number): string {
  if (m.up === false) return "It's off, or it can't be reached. Whatever can run on the other laptop has moved there.";
  const list: string[] = [];
  if (m.boot !== null) list.push(`On for ${span(now - m.boot)} without a break.`);
  if (m.in !== null && m.out !== null) list.push(`${flow(m.in)} come in every second, and ${flow(m.out)} go out.`);
  if (m.battery !== null && m.plugged !== null) list.push(m.plugged ? `It's plugged in, and its battery is at ${m.battery}%.` : `It isn't plugged in, and its battery is at ${m.battery}%.`);
  return list.join(" ");
}

// The paper.

const zone = "Europe/Tirane", box = get("curves").parentElement!, paper = get<SVGSVGElement>("curves"), cursor = get<HTMLInputElement>("day-cursor");
const keys = get("day-keys"), table = get("day-table"), clock = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" });
const left = 38, right = 14, top_ = 14, bottom = 48;

let address = "", day: Day | null = null, asked = 0, measure: "cpu" | "memory" | "temperature" = "cpu", at = Infinity;

export function connect(keyhole: string) {
  address = keyhole;
  let timer: ReturnType<typeof setInterval> | undefined;
  whileSeen(box, (seen) => {
    clearInterval(timer);
    if (!seen) return;
    ask();
    timer = setInterval(ask, 60_000);
  });
}

/** There's something new every quarter of an hour. */
async function ask() {
  if (!address || day && Date.now() - asked < 15 * 60_000) return;
  asked = Date.now();
  try {
    const answer = await fetch(`${address}/day`, { signal: AbortSignal.timeout(10_000) });
    const now = answer.ok ? read<Day>(await answer.text()) : null;
    if (now?.machines.length) day = now;
  } catch { /* the paper stays as it is */ }
  draw();
}

const unit = () => measure === "temperature" ? " °C" : "%";
const from = () => measure === "temperature" ? 20 : 0;
const steps = () => Math.max(2, ...day?.machines.map((m) => m[measure].length) ?? [97]);
const place = () => Math.min(at, steps() - 1);

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, name: string, attributes: Record<string, string | number>, text = "") => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  if (name) e.setAttribute("class", name);
  for (const [key, value] of Object.entries(attributes)) e.setAttribute(key, `${value}`);
  e.textContent = text;
  return e;
};

const shape = (name: string) => name === "cachyos" ? "round" : "square";
let x = (i: number) => i, y = (value: number) => value, hair: SVGLineElement, dots: SVGElement[] = [];

function draw() {
  const width = box.clientWidth, height = box.clientHeight, count = steps(), low = from();
  if (!width) return;
  x = (i) => left + i / (count - 1) * (width - left - right);
  y = (value) => height - bottom - (Math.max(low, Math.min(100, value)) - low) / (100 - low) * (height - top_ - bottom);
  const start = day?.start ?? Math.floor(Date.now() / 900_000) * 900 - 86_400, every = width < 560 ? 6 : 3;
  const rules: SVGElement[] = [];
  for (let n = low; n <= 100; n += 20) {
    rules.push(svg("line", n === low ? "rule strong" : "rule", { x1: left, x2: width - right, y1: y(n), y2: y(n) }), svg("text", "", { x: left - 8, y: y(n) + 4, "text-anchor": "end" }, `${n}`));
  }
  for (const { at, hour } of hours(start, day?.step ?? 900, count, zone)) {
    rules.push(svg("line", hour % every ? "rule" : "rule strong", { x1: x(at), x2: x(at), y1: top_, y2: y(low) }));
    if (hour % every === 0 && x(at) > left + 10 && x(at) < width - 30) rules.push(svg("text", "", { x: x(at), y: height - 31, "text-anchor": "middle" }, `${hour}:00`));
  }
  const lines = (day?.machines ?? []).map((m) => svg("path", `ink ${shape(m.name)}`, { d: curve(m[measure], x, y) }));
  hair = svg("line", "hair", { y1: top_, y2: height - 24 });
  dots = names.map((name) => name === "cachyos" ? svg("circle", "dot round", { r: 6 }) : svg("rect", "dot square", { width: 11, height: 11, x: -5.5, y: -5.5 }));
  paper.replaceChildren(...rules, ...lines, hair, ...dots);
  cursor.max = `${count - 1}`;
  cursor.style.setProperty("left", `${left - 11}px`);
  cursor.style.setProperty("width", `${width - left - right + 22}px`);
  write();
  point();
}

/** Puts the cursor somewhere, and reads what's written there. */
function point() {
  const i = place(), last = steps() - 1, time = day ? clock.format((day.start + i * day.step) * 1000) : "";
  hair.setAttribute("x1", `${x(i)}`);
  hair.setAttribute("x2", `${x(i)}`);
  say(get("day-time"), !day ? "Nothing yet" : i === last ? "Just now" : `At ${time}`);
  const said: string[] = [];
  for (const [n, name] of names.entries()) {
    const value = day?.machines.find((m) => m.name === name)?.[measure][i] ?? null;
    dots[n]!.setAttribute("visibility", value === null ? "hidden" : "visible");
    if (value !== null) dots[n]!.setAttribute("transform", `translate(${x(i)} ${y(value)})`);
    const text = value === null ? "–" : `${value}${unit()}`;
    say(get(`day-${name}`), text);
    said.push(`${name} ${value === null ? "unknown" : text}`);
  }
  if (cursor.value !== `${i}`) cursor.value = `${i}`;
  cursor.setAttribute("aria-valuetext", day ? `${time}, ${said.join(", ")}` : "Nothing yet");
}

/** The same as numbers, one line for every hour. */
function write() {
  if (!day || !(table.parentElement as HTMLDetailsElement).open) return;
  const head = make("tr", "", ...["Time", ...names].map((name) => { const th = make("th", "", name); th.scope = "col"; return th; }));
  const body = hours(day.start, day.step, steps(), zone).map(({ at, hour }) => {
    const time = make("th", "", `${hour}:00`);
    time.scope = "row";
    return make("tr", "", time, ...names.map((name) => {
      const value = day!.machines.find((m) => m.name === name)?.[measure][at] ?? null;
      return make("td", "", value === null ? "–" : `${value}${unit()}`);
    }));
  });
  table.replaceChildren(make("thead", "", head), make("tbody", "", ...body));
}

const go = (e: PointerEvent) => {
  const paperBox = box.getBoundingClientRect();
  at = nearest(e.clientX - paperBox.left, left, paperBox.width - right, steps());
  if (at === steps() - 1) at = Infinity;
  point();
};
box.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || e.buttons) go(e); });
box.addEventListener("pointerdown", go);
box.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && document.activeElement !== cursor) { at = Infinity; point(); } });
cursor.addEventListener("input", () => { at = Number(cursor.value) === steps() - 1 ? Infinity : Number(cursor.value); point(); });
keys.addEventListener("change", () => {
  measure = keys.querySelector<HTMLInputElement>("input:checked")!.value as typeof measure;
  draw();
});
table.parentElement!.addEventListener("toggle", write);
new ResizeObserver(draw).observe(box);
draw();
