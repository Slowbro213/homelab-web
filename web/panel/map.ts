// The wall with everything that runs: its lamps, the plates that say what a part is,
// and the lines to whatever it may talk to.
import { isOld, type News } from "./connection.ts";
import { roll } from "./drums.ts";
import { get, lampClass, make, say } from "./dom.ts";
import { rows, share, size, span, type Share, type Spot } from "./pods.ts";
import { draw, Wall, type Block, type Way } from "./router.ts";
import { many } from "./words.ts";

type Place = Spot & { title: string; asks: string[]; link: HTMLAnchorElement; lamps: HTMLElement; plate: HTMLElement; pods_: HTMLElement; now: Share | undefined };

const wall = get("wall"), lines = get<SVGSVGElement>("lines"), count = get("map-count"), keys = get("map-keys"), plates = get("plates");
const words = (text = "") => text.split(" ").filter(Boolean);

const places: Place[] = [...wall.querySelectorAll<HTMLElement>(".part")].map((e) => {
  const link = e.querySelector("a")!, plate = get(e.dataset.part!);
  return {
    id: e.dataset.part!, space: e.dataset.space!, pods: words(e.dataset.pods), asks: words(e.dataset.asks), title: link.querySelector("b")!.textContent!,
    link, lamps: link.querySelector<HTMLElement>(".lamps")!, plate, pods_: plate.querySelector<HTMLElement>(".pods")!, now: undefined,
  };
});
const byID = new Map(places.map((p) => [p.id, p]));

let chosen: Place | null = null, only = "";

export function show(news: News) {
  const now = Date.now(), good = news.there === true && !isOld(news, now) && news.panel;
  const all = good ? share(places, news.panel!.parts) : undefined;
  for (const place of places) {
    place.now = all?.get(place.id);
    light(place);
  }
  if (chosen) tell(chosen);
  if (!good) {
    say(count, news.there === null ? "Looking for the homelab." : "Nobody can say what's on right now, so all lamps are dark.");
    return;
  }
  const pods = news.panel!.parts.flatMap((p) => p.pods).filter((p) => p.state !== "stopping");
  const on = (name: string) => pods.filter((p) => p.on === name).length;
  const asleep = news.panel!.parts.reduce((n, p) => n + p.asleep.length, 0), { others, facts, now: time } = news.panel!;
  say(count, `${pods.length} lamps are on. Each one is a pod, which is a program, or a few that belong together. The ${on("cachyos")} round ones run on cachyos, and the ${on("tux")} square ones on tux. ` +
    `${many(asleep, "app is", "apps are")} asleep until somebody needs ${asleep === 1 ? "it" : "them"}.${others ? ` ${many(others, "more pod belongs", "more pods belong")} to projects that I don't show here.` : ""}`);
  const tally: Record<string, number | null> = {
    pods: pods.length + others, apps: facts.apps, synced: facts.synced, rules: facts.rules, volumes: facts.volumes,
    backup: facts.backup === null ? null : Math.max(0, (time - facts.backup) / 3600),
  };
  for (const [name, number] of Object.entries(tally)) roll(get(`tally-${name}`), number);
}

function light({ now, lamps, link, title }: Place) {
  const glass = now?.pods.map((p) => ({ on: p.on, state: only && p.on !== only ? "" : p.state })) ?? [];
  const names = glass.map((g) => lampClass(g.on, g.state));
  // Sleeping apps have a socket, too. So does everything while nobody knows better.
  for (let i = 0; i < (now?.asleep.length ?? 0); i++) names.push("lamp round");
  if (now === undefined) for (let i = 0; i < lamps.children.length; i++) names.push("lamp round");
  if (now?.sealed) names.push("lamp waiting");
  while (lamps.children.length > names.length) lamps.lastElementChild!.remove();
  while (lamps.children.length < names.length) lamps.append(make("i"));
  for (const [i, name] of names.entries()) if (lamps.children[i]!.className !== name) lamps.children[i]!.className = name;
  const lit = now?.pods.filter((p) => p.state === "on").length ?? 0;
  link.setAttribute("aria-label", now === undefined ? title : now.sealed ? `${title}, not shown` : `${title}, ${many(lit, "lamp")} on`);
}

/** Lists the pods on a part's plate. */
function tell({ now, pods_ }: Place) {
  const time = Date.now() / 1000;
  const list = rows(now?.pods ?? []).map((row) => {
    const lamps = make("span", "lamps", ...row.pods.map((p) => make("i", lampClass(p.on, p.state))));
    const age = row.since === null ? "" : `for ${span(time - row.since)}`;
    return make("li", "", lamps, make("b", "", row.name), make("span", "size", [age, size(row.memory)].filter(Boolean).join(", ")));
  });
  for (const name of now?.asleep ?? []) list.push(make("li", "", make("span", "lamps", make("i", "lamp round")), make("b", "", name), make("span", "size", "asleep")));
  pods_.replaceChildren(...list);
}

function choose(place: Place | null) {
  chosen?.plate.classList.remove("chosen");
  chosen?.link.removeAttribute("aria-current");
  chosen = place;
  if (place) {
    place.plate.classList.add("chosen");
    place.link.setAttribute("aria-current", "true");
    tell(place);
  }
  for (const other of places) other.link.classList.toggle("near", !!place && (place.asks.includes(other.id) || other.asks.includes(place.id)));
  lay();
}

const svg = "http://www.w3.org/2000/svg";

/** Draws the lines, from where the blocks really are. */
function lay() {
  lines.replaceChildren();
  if (!chosen) return;
  const tile = 24, box = wall.getBoundingClientRect();
  // Lines may go around the outside if there's room for them.
  const rim = box.left >= tile ? 1 : 0;
  const block = (e: Element): Block => {
    const b = e.getBoundingClientRect(), x = Math.round((b.left - box.left) / tile), y = Math.round((b.top - box.top) / tile);
    return { x: x + rim, y, w: Math.ceil((b.right - box.left) / tile - 0.1) - x, h: Math.ceil((b.bottom - box.top) / tile - 0.1) - y };
  };
  const blocks = new Map(places.map((p) => [p.id, block(p.link)]));
  const titles = [...wall.querySelectorAll("h3 span")].map(block);
  const grid = new Wall(Math.round(box.width / tile) + 2 * rim, Math.round(box.height / tile) + 1, [...blocks.values(), ...titles]);
  const from = blocks.get(chosen.id)!, id = chosen.id;
  const out = chosen.asks.map((a) => blocks.get(a)!), into = places.filter((p) => p.asks.includes(id)).map((p) => blocks.get(p.id)!);
  const nets = [{ name: "out", ways: grid.connect(from, out) }, { name: "in", ways: grid.connect(from, into) }];
  const path = (name: string, d: string) => {
    const p = document.createElementNS(svg, "path");
    p.setAttribute("class", name);
    p.setAttribute("d", d);
    return p;
  };
  const shift = (way: Way) => way.map(({ x, y }) => ({ x: x - rim, y }));
  for (const { name, ways } of nets) {
    const all = ways.filter((w) => w !== null).map(shift), ds = all.map((w) => draw(w, tile, 9));
    lines.append(...ds.map((d) => path("case", d)), ...ds.map((d) => path(name, d)), ...ds.map((d) => path(name === "out" ? "flow" : "flow back", d)));
    for (const way of all) {
      // The arrow points at whoever listens: the others, or the chosen one.
      const [tip, before] = name === "out" ? [way.at(-1)!, way.at(-2)!] : [way[0]!, way[1]!];
      if (name === "in" && !touches(from, tip, rim)) continue;
      lines.append(path(`head ${name}`, head(tip, before, tile)));
    }
  }
}

function touches(b: Block, p: { x: number; y: number }, rim: number): boolean {
  const x = p.x + rim;
  return x >= b.x && x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
}

function head(tip: { x: number; y: number }, before: { x: number; y: number }, tile: number): string {
  const dx = Math.sign(tip.x - before.x), dy = Math.sign(tip.y - before.y), x = tip.x * tile, y = tip.y * tile;
  return `M${x} ${y}L${x - 11 * dx - 7 * dy} ${y - 11 * dy - 7 * dx}L${x - 11 * dx + 7 * dy} ${y - 11 * dy + 7 * dx}z`;
}

/** The part that a link on this page is about. */
function target(e: Event): Place | undefined {
  const link = (e.target as Element).closest?.<HTMLAnchorElement>("a[href^='#']");
  return link ? byID.get(link.hash.slice(1)) : undefined;
}

document.addEventListener("click", (e) => {
  const place = target(e);
  if (!place || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  const again = place === chosen && wall.contains(e.target as Node);
  choose(again ? null : place);
  history.replaceState(null, "", again ? "#map" : `#${place.id}`);
  if (again) return;
  if (!wall.contains(e.target as Node)) {
    place.plate.focus({ preventScroll: true });
    if (!plates.contains(e.target as Node)) wall.scrollIntoView();
  } else if (e.detail === 0) {
    place.plate.focus({ preventScroll: true }); // it came from the keyboard, so go where the link leads
  }
});
plates.addEventListener("keydown", (e) => { if (e.key === "Escape") chosen?.link.focus(); });
keys.addEventListener("change", () => {
  only = keys.querySelector<HTMLInputElement>("input:checked")!.value;
  for (const place of places) light(place);
});

for (const { plate, link } of places) {
  const close = make("button", "close", "Close");
  close.type = "button";
  close.addEventListener("click", () => { choose(null); link.focus({ preventScroll: true }); });
  plate.prepend(close);
}

const wide = matchMedia("(min-width: 1200px)");
new ResizeObserver(lay).observe(wall);
const asked = byID.get(location.hash.slice(1));
choose(asked ?? (wide.matches ? byID.get("traefik")! : null));
if (asked) wall.scrollIntoView();
