// The recorder: asks for a lamp again and again, and writes down who answers.
import type { News } from "./connection.ts";
import type { Run } from "./protocol.ts";
import { calm, get, lampClass, say, whileSeen } from "./dom.ts";
import { onTheWall, Sockets } from "./sockets.ts";
import { Tape } from "./tape.ts";
import { names, report } from "./words.ts";

const speed = 24; // pixels of paper in a second, so a tile is a second
const quietly = 1000, closely = 250, seldom = 5000;
const patience = 6000; // how long to wait for an answer after a run

const canvas = get<HTMLCanvasElement>("paper"), pen = canvas.getContext("2d")!;
const rows = [...get("sockets").children] as HTMLElement[];
const wanted = get("wanted"), lit = get("lit"), differs = get("differs"), recorded = get("recorded"), text = get("report");
const usual = text.textContent!;
const sockets = new Sockets(rows.length), tape = new Tape();

let news: News | null = null;
let seen = false, asking = false, missed = 0, drawn = 0;
let running: number | null = null, told: number | null = null;
// A run that's over, until the first answer after it. Traefik only looks for new lamps
// every other second.
let over: { run: Run; at: number; recording: boolean } | null = null, silent = false;

/** Shows what's in the box now. */
export function show(now: News) {
  news = now;
  const box = now.box, at = Date.now(), recording = now.recording !== undefined, lamps = box?.lamps ?? (now.crowded && now.there ? onTheWall(now.panel) : null);
  if (lamps) {
    sockets.place(lamps);
    tape.lamps(sockets.lamps, at);
  } else {
    tape.lift(at);
  }
  for (const [i, row] of rows.entries()) {
    const lamp = lamps ? sockets.lamps[i] : null;
    const [glass, id, on] = row.children as unknown as [HTMLElement, HTMLElement, HTMLElement];
    glass.className = lamp ? lampClass(lamp.on, lamp.state) : "lamp empty";
    say(id, lamp?.id ?? "");
    say(on, !lamp ? "" : lamp.state === "waiting" ? "no laptop yet" : lamp.state === "on" ? lamp.on : `${lamp.state} on ${lamp.on}`);
  }
  const working = lamps?.filter((l) => l.state === "on").length;
  roll(wanted, box?.wanted);
  roll(lit, working);
  differs.hidden = !box || working === box.wanted && box.lamps.length === box.wanted;
  recorded.hidden = !recording;

  const run = box?.run;
  if (run && !run.done && running !== run.id) {
    running = run.id;
    tape.note(at - run.ms, recording ? `Recording: ${names[run.what]}` : names[run.what]);
    say(text, recording ? `${names[run.what]}, from a recording. Every mark on the paper is an answer that I got.`
      : `${names[run.what]}: on its way. Every mark on the paper is an answer to your browser.`);
    ask();
  }
  if (run?.done && running === run.id && told !== run.id) {
    told = run.id;
    over = { run, at, recording };
    setTimeout(sum, patience, over);
  }
}

/** Says what a run meant for this browser. */
function sum(which: typeof over) {
  if (!which || over !== which) return;
  over = null;
  say(text, report(which.run, tape.count(which.at - which.run.ms, Date.now()), which.recording));
}

/** Writes down an answer from a recording. */
export function hear(lamp: string | null, took: number) {
  tape.answer(Date.now(), lamp, took);
  if (lamp) sum(over);
}

function roll(counter: HTMLElement, number: number | undefined) {
  const digit = number === undefined ? "–" : `${number}`;
  if (counter.textContent === digit) return;
  counter.textContent = digit;
  if (!calm.matches) counter.animate({ translate: ["0 -30%", "0 0"], opacity: [0.2, 1] }, { duration: 160, easing: "ease-out" });
}

let next: ReturnType<typeof setTimeout> | undefined;

function ask() {
  clearTimeout(next);
  if (!seen) return;
  if (asking && document.hidden) return;
  const busy = news?.box?.run?.done === false || over, played = () => news?.recording !== undefined;
  next = setTimeout(ask, busy ? closely : missed > 10 ? seldom : quietly);
  if (played()) return;
  asking = true;
  const asked = performance.now(), ending = over;
  fetch("/lamp", { cache: "no-store", signal: AbortSignal.timeout(3000) }).then(async (answer) => {
    const { lamp } = await answer.json() as { lamp: string };
    if (!answer.ok || typeof lamp !== "string") throw new Error("that wasn't a lamp");
    if (silent) say(text, usual);
    silent = false;
    missed = 0;
    if (played()) return;
    tape.answer(Date.now(), lamp, performance.now() - asked);
    sum(ending);
  }).catch(() => {
    if (++missed >= 3 && running === told && !over && !silent) {
      silent = true;
      say(text, "Your browser goes on asking for a lamp, but nobody answers.");
    }
    if (seen && !played()) tape.answer(Date.now(), null, performance.now() - asked);
  }).finally(() => { asking = false; });
}

whileSeen(canvas, (now) => {
  seen = now;
  if (seen) {
    ask();
    if (news) show(news);
    requestAnimationFrame(draw);
  } else {
    clearTimeout(next);
    tape.lift(Date.now());
  }
});

const ink = "#1d1a14", amber = "#e79a1f", brown = "#8f5405", red = "#c9281d", rule = "#56703a";
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Tirane", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const hatch = stripes();

function stripes(): CanvasPattern {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 6;
  const c = tile.getContext("2d")!;
  c.strokeStyle = brown;
  c.lineWidth = 1.6;
  for (const x of [-6, 0, 6]) { c.beginPath(); c.moveTo(x, 6); c.lineTo(x + 6, 0); c.stroke(); }
  return pen.createPattern(tile, "repeat")!;
}

function draw() {
  if (!seen) return;
  requestAnimationFrame(draw);
  const now = calm.matches ? Math.floor(Date.now() / 1000) * 1000 : Date.now();
  const scale = devicePixelRatio, width = canvas.clientWidth, height = canvas.clientHeight;
  // Paper that moves less than a pixel doesn't have to be drawn again.
  const moved = Math.floor(now / 1000 * speed * scale);
  if (moved === drawn && canvas.width === Math.round(width * scale)) return;
  drawn = moved;
  if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
  }
  const first = now - width / speed * 1000 - 1000;
  tape.forget(first - 60_000);
  const x = (at: number) => width - (now - at) / 1000 * speed;
  const row = rows[0]!.offsetHeight, bottom = height - 20, middle = (i: number) => row * i + row / 2;
  const nobody = (row * rows.length + bottom) / 2;

  pen.setTransform(scale, 0, 0, scale, 0, 0);
  pen.clearRect(0, 0, width, height);
  pen.font = '11px "B612", sans-serif';
  pen.textBaseline = "middle";
  for (let s = Math.ceil(first / 1000); s * 1000 <= now; s++) {
    const five = s % 5 === 0, at = Math.round(x(s * 1000) * scale) / scale;
    pen.fillStyle = rule;
    pen.globalAlpha = five ? 0.5 : 0.22;
    pen.fillRect(at, 0, 1, bottom);
    if (five) {
      pen.globalAlpha = 0.85;
      pen.fillStyle = ink;
      pen.fillText(clock.format(s * 1000), at + 4, height - 9);
    }
  }
  pen.fillStyle = rule;
  for (let i = 1; i <= rows.length; i++) { pen.globalAlpha = i === rows.length ? 0.7 : 0.35; pen.fillRect(0, row * i, width, 1); }
  pen.globalAlpha = 0.7;
  pen.fillRect(0, bottom, width, 1);
  pen.globalAlpha = 1;

  for (const { socket, state, from, to } of tape.bands) {
    const left = Math.max(-2, x(from)), wide = x(to ?? now) - left, top = middle(socket) - 5;
    if (wide <= 0) continue;
    pen.fillStyle = state === "on" ? amber : state === "starting" ? hatch : "transparent";
    pen.fillRect(left, top, wide, 10);
    pen.strokeStyle = brown;
    pen.setLineDash(state === "waiting" ? [2, 3] : []);
    pen.strokeRect(left + 0.5, top + 0.5, Math.max(0, wide - 1), 9);
  }
  pen.setLineDash([]);
  for (const { at, lamp } of tape.marks) {
    const socket = lamp === null ? undefined : sockets.where(lamp);
    pen.fillStyle = lamp === null ? red : ink;
    pen.fillRect(x(at) - 2, (socket === undefined ? nobody : middle(socket)) - 11, lamp === null ? 3 : 2, 22);
  }
  pen.font = '13px "Panel Gothic", sans-serif';
  for (const { at, text } of tape.notes) {
    const left = x(at);
    pen.fillStyle = red;
    pen.fillRect(left, 0, 2, bottom);
    const label = text.toUpperCase(), wide = pen.measureText(label).width + 12;
    pen.fillRect(left, 0, wide, 18);
    pen.fillStyle = "#fff";
    pen.fillText(label, left + 6, 10);
  }
  pen.fillStyle = ink;
  for (let i = 0; i <= rows.length; i++) {
    const y = i < rows.length ? middle(i) : nobody;
    pen.beginPath(); pen.moveTo(width, y - 5); pen.lineTo(width - 9, y); pen.lineTo(width, y + 5); pen.fill();
  }
}
