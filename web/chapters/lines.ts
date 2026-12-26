// Lines from the logs, as they come in. The list itself only changes when somebody asks for it, or before they can see it.
import { when } from "../live/lines.ts";
import type { Homelab } from "../live/homelab.ts";
import type { LogLine } from "../live/protocol.ts";
import { many, reading } from "../live/words.ts";
import { all, calm, get, make, say } from "./dom.ts";
import { fill, kindOf, known, Slip } from "./kinds.ts";
import { read } from "./reader.ts";
import type { Stage } from "./stage.ts";

const few = 8, more = 10;

export function begin(homelab: Homelab, stage: Stage) {
  const { logs } = homelab, list = get("slips"), sorts = all<HTMLButtonElement>("#sorts button"), lately = get("lately"), fresh = get("fresh"), older = get("older");
  const rows: Slip[] = [], none = make("li", "none", "There's nothing from this layer right now.");
  /** Whichever layer somebody wants to read about, how much of it, and what's in the list right now. */
  let layer = "", long = few, shown: LogLine[] = [], recorded = false;
  /** Whether nobody has got to the list yet. */
  let below = true;
  /** The line that somebody is reading. */
  let open: LogLine | null = null;

  const now = () => logs.lines.filter((line) => known(line) && (!layer || kindOf(line).layer === layer));
  const note = (line: LogLine) => when(line, Date.now(), recorded);
  /** Shows in the list which one is open. The list may have changed in the meantime. */
  const mark = () => {
    const at = open ? shown.findIndex((l) => l.id === open!.id) : -1;
    for (const [i, { button }] of rows.entries()) if (i === at) button.setAttribute("aria-current", "true"); else button.removeAttribute("aria-current");
    return at < long ? rows[at]?.button : undefined;
  };
  // Whatever comes in while somebody reads doesn't get in between: they turn the pages of the list as it was.
  const choose = (line: LogLine) => read({ lines: shown, backwards: true, turned: (line) => {
    open = line;
    if (line) travel([line]);
    return mark();
  } }, line);

  /** Puts lines into the list. New ones light up for a moment. */
  const write = (lines: LogLine[], light = false) => {
    const before = new Set(shown.map((l) => `${l.id} ${l.at}`));
    [shown, recorded] = [lines, logs.recorded];
    for (const [i, line] of lines.slice(0, long).entries()) {
      const row = rows[i] ??= new Slip(choose);
      row.show(line, note(line));
      if (light && !calm.matches && !before.has(`${line.id} ${line.at}`)) row.item.animate([{ backgroundColor: "#e3e6ea" }, { backgroundColor: "#e3e6ea00" }], { duration: 1800, easing: "ease-out" });
    }
    if (lines.length || !waiting()) fill(list, lines.length ? rows.slice(0, Math.min(long, lines.length)).map((r) => r.item) : [none]);
    older.hidden = lines.length <= long;
    mark();
    tell();
  };
  const waiting = () => !logs.lines.length;
  /** How many there are that the list doesn't have yet. */
  const missing = () => {
    const last = shown[0]?.at ?? 0;
    return now().filter((l) => l.at > last).length;
  };

  const tell = () => {
    const { there } = homelab.news, lines = now(), n = shown.length ? missing() : 0;
    fresh.hidden = !n || there === false;
    lately.hidden = !fresh.hidden;
    if (!fresh.hidden) say(fresh, `Show ${many(n, "new line")}`);
    const name = sorts.find((s) => s.dataset.layer === layer)?.dataset.name, text = reading(logs, there, lines.length, Date.now());
    if (lately.textContent !== `${name ? `${name}. ` : ""}${text}`) lately.replaceChildren(...name ? [make("b", "", `${name}.`), " "] : [], text);
  };

  // What's there before the first lines are
  list.append(...Array.from({ length: few }, () => make("li", "blank")));
  new IntersectionObserver(([entry]) => { below = !entry!.isIntersecting && entry!.boundingClientRect.top > 0; }).observe(list);

  homelab.written((news) => {
    const lines = now(), first = shown.slice(0, long), last = first.at(-1);
    // Whoever has read something real doesn't need the recording, and the other way around.
    if (below || !last || recorded !== logs.recorded) write(lines);
    // What's further down may come in, but the lines on the screen stay where they are.
    else write([...first, ...lines.filter((l) => l.at <= last.at && !first.some(({ id }) => id === l.id))]);
    travel(news.slice(0, 6));
  });
  fresh.addEventListener("click", () => { write(now(), true); rows[0]?.button.focus({ preventScroll: true }); });
  older.addEventListener("click", () => {
    const at = long;
    long += more;
    write(shown);
    // The button may be gone now, and whoever uses a keyboard wants to go on below it.
    if (older.hidden) rows[at]?.button.focus({ preventScroll: true });
  });
  for (const key of sorts) key.addEventListener("click", () => {
    layer = key.dataset.layer!;
    long = few;
    for (const k of sorts) k.setAttribute("aria-pressed", `${k === key}`);
    write(now());
    point();
  });

  // ---- the drawing ----

  const point = () => stage.point(layer ? stage.parts(layer) : null, layer);
  /** A line goes from whoever has written it to Loki, and from there to the visitor. */
  const travel = (lines: LogLine[], wait = 0) => {
    if (stage.here !== "lines") return;
    for (const [i, line] of lines.entries()) stage.send({ path: stage.road(kindOf(line).part ?? "", line), from: performance.now() + wait + i * 260, lasts: 2100, kind: "slip" });
  };
  stage.moved.push((here) => {
    if (here !== "lines") return;
    if (layer) point();
    travel(shown.slice(0, 5), 900);
  });

  setInterval(() => {
    if (stage.here !== "lines") return;
    tell();
    for (const [i, line] of shown.slice(0, long).entries()) rows[i]!.show(line, note(line));
  }, 1000);
  homelab.hear(tell);
}
