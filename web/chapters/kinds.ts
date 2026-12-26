// What everybody needs who shows lines from the logs: which kinds there are, and how one of them looks in a list.
import { about as aboutIn, tell, titles, type Kind } from "../live/lines.ts";
import type { LogLine } from "../live/protocol.ts";
import { all, get, make, say, words } from "./dom.ts";

const kinds = new Map((JSON.parse(get("kinds").textContent) as Kind[]).map((kind) => [kind.kind, kind]));
const spots = all(".card[data-zone]").map(({ dataset: d }) => ({ id: d.part!, title: d.title!, space: d.space!, pods: words(d.pods) }));
const called = titles(spots, all(".nap").map(({ dataset: d }) => ({ space: d.space!, name: d.name!, title: d.title! })));

export const kindOf = (line: LogLine): Kind => kinds.get(line.kind)!;
/** Keyhole may know kinds that this page hasn't heard of yet. */
export const known = (line: LogLine): boolean => kinds.has(line.kind);
/** What a line says, after the name of whoever does something in it. */
export const sentence = (line: LogLine): string => tell(line, kindOf(line), called);
/** The part that a line is about, and what people call a part. */
export const about = (line: LogLine): string | undefined => aboutIn(line, spots);
export const title = (part: string): string => spots.find((s) => s.id === part)?.title ?? part;

/** A copy of a picture that the page has already. */
function picture(name: string, of: string): SVGSVGElement {
  const [svg, use] = (["svg", "use"] as const).map((tag) => document.createElementNS("http://www.w3.org/2000/svg", tag)) as [SVGSVGElement, SVGUseElement];
  svg.setAttribute("class", name);
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", `#${of}`);
  svg.append(use);
  return svg;
}

/** Whose line it is: a logo on a piece of its layer, or else the layer itself. */
export function tile(): { tile: HTMLElement; show: (line: LogLine) => void } {
  const tile = make("span", "tile");
  let shown = "";
  return { tile, show: (line) => {
    const { logo, layer } = kindOf(line);
    if (shown === `${layer} ${logo}`) return;
    shown = `${layer} ${logo}`;
    tile.dataset.color = layer;
    tile.replaceChildren(logo ? picture("logo", `logo-${logo}`) : picture("sheet", `sheet-${layer}`));
  } };
}

/** Fills a list, but leaves it alone if it's all in there already: whatever is taken out and put back loses the focus, and a tap. */
export function fill(list: Element, items: Element[]) {
  if (list.children.length !== items.length || items.some((item, i) => list.children[i] !== item)) list.replaceChildren(...items);
}

/** A line in a list. The same element can show another line later, so that nobody taps on something that's just gone. */
export class Slip {
  line: LogLine | null = null;
  readonly button = make("button");
  readonly item = make("li", "", this.button);
  #icon = tile();
  #who = make("b");
  #text = make("span");
  #note = make("small");

  constructor(pressed: (line: LogLine) => void) {
    this.button.type = "button";
    this.button.append(this.#icon.tile, make("span", "", make("span", "", this.#who, " ", this.#text), this.#note));
    this.button.addEventListener("click", () => { if (this.line) pressed(this.line); });
  }

  /** `note` is what's in small letters below. */
  show(line: LogLine, note: string) {
    this.#icon.show(line);
    say(this.#who, kindOf(line).who);
    say(this.#text, sentence(line));
    say(this.#note, note);
    this.line = line;
  }
}
