// The place where one line from the logs can be read, with the original and what's behind it. It's a card like
// the others, and there's only one for the whole page.
import { moment, short, values } from "../live/lines.ts";
import type { Homelab } from "../live/homelab.ts";
import type { LogLine } from "../live/protocol.ts";
import { limit } from "../model/space.ts";
import { back } from "./cards.ts";
import { get, make, say } from "./dom.ts";
import { about, kindOf, sentence, tile, title } from "./kinds.ts";
import type { Stage } from "./stage.ts";

/** Lines that belong together, one page for each. */
export type Book = {
  lines: LogLine[];
  /** Whether the first one is the newest. */
  backwards: boolean;
  /** Called for each line that's shown, and with nothing in the end. Returns what the focus goes back to. */
  turned: (line: LogLine | null) => HTMLElement | undefined;
};

/** Opens a book where a line is. */
export let read: (book: Book, line: LogLine) => void = () => {};

export function begin(_: Homelab, stage: Stage) {
  const card = get("line"), heading = get("line-title"), text = get("line-text"), meanings = get("line-values"), icon = tile(), says = make("span");
  const keys = [[get("earlier"), 1], [get("later"), -1]] as const;
  let book: Book | null = null, page = 0;
  heading.append(icon.tile, says);

  /** Which line is on the next page, if there's one. */
  const next = (way: number) => page + (book!.backwards ? way : -way);
  const show = (to: number) => {
    if (!book) return;
    page = to;
    const line = book.lines[page]!, kind = kindOf(line), all = values(line);
    card.dataset.color = kind.layer;
    icon.show(line);
    say(says, `${kind.who} ${sentence(line)}`);
    say(get("line-when"), moment(line, Date.now()));
    say(get("line-place"), `${page + 1} of ${book.lines.length}`);
    say(get("line-why"), kind.why);
    text.replaceChildren(...line.text.map((piece) => {
      // JSON has no spaces, so without these, it would be cut anywhere.
      if (typeof piece === "string") return piece.split(/(?<=,)(?=["{])/).flatMap((text, i) => i ? [make("wbr"), text] : [text]);
      if (piece) return [make("mark", "", piece[1])];
      // Spaces that nothing breaks at, so it stays with the comma behind it.
      const gap = make("span", "blacked", "\u00a0".repeat(6));
      gap.role = "img";
      gap.ariaLabel = "blacked out";
      return [gap];
    }).flat());
    get("line-gaps").hidden = !line.text.includes(null);
    meanings.replaceChildren(...[...all].flatMap(([name, texts]) => kind.means[name] && !(name === "name" && texts[0] === all.get("pod")?.[0]) ? [make("div", "", make("dt", "", ...texts.flatMap((t, i) => [...i ? [" "] : [], make("mark", "", t)])), make("dd", "", kind.means[name]))] : []));
    for (const [key, way] of keys) key.setAttribute("aria-disabled", `${!book.lines[next(way)]}`);
    card.scrollTop = 0;
    const row = book.turned(line);
    if (row) back.to = row;
    point(line);
  };

  /** Shows in the drawing whose line it is, and whom it's about. If neither is in there, that's the laptop it's from. */
  const point = (line: LogLine) => {
    const { part = "", who } = kindOf(line), subject = about(line) ?? "", lamp = line.pod && subject === "glovebox" ? short(line.pod) : "";
    const [writer, other, machine] = [part, subject, line.on ?? ""].map((p) => p && stage.shows(p) ? p : "") as [string, string, string], at = writer || other || machine;
    // Keyhole's three programs share a card, but each of them writes its own lines.
    const own = writer ? stage.pod(writer, writer === "keyhole" ? who.toLowerCase() : line.pod) : stage.model.place(lamp) ? lamp : stage.model.place(line.pod ?? "") ? line.pod! : "";
    const to = other && writer && other !== writer ? [{ from: writer, to: other, ends: [own, stage.model.place(lamp) ? lamp : stage.pod(other)] as const }] : [];
    stage.choose(at, own === lamp && lamp ? lamp : writer === "keyhole" ? who : title(at), to, own, kindOf(line).layer);
  };

  const turn = (way: number) => { if (book?.lines[next(way)]) show(next(way)); };
  for (const [key, way] of keys) key.addEventListener("click", () => turn(way));
  card.addEventListener("keydown", (e) => {
    const way = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : 0;
    if (!way || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    turn(way);
  });
  card.addEventListener("beforetoggle", (e) => {
    if ((e as ToggleEvent).newState === "open") return;
    book?.turned(null);
    book = null;
  });
  read = (now, line) => {
    book?.turned(null);
    book = now;
    card.dataset.pages = now.lines.length > 1 ? "several" : "one";
    if (!card.matches(":popover-open")) card.showPopover();
    show(limit(now.lines.indexOf(line), 0, now.lines.length - 1));
    heading.focus({ preventScroll: true });
  };
}
