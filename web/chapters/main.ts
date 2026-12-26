// Connects the page with the drawing, and both with the homelab.
import { Homelab } from "../live/homelab.ts";
import { status } from "../live/words.ts";
import * as asleep from "./asleep.ts";
import * as brain from "./brain.ts";
import * as cards from "./cards.ts";
import { all, get, say, words } from "./dom.ts";
import * as facts from "./facts.ts";
import * as guards from "./guards.ts";
import * as laptops from "./laptops.ts";
import * as layers from "./layers.ts";
import * as lines from "./lines.ts";
import * as log from "./log.ts";
import * as pull from "./pull.ts";
import * as reader from "./reader.ts";
import * as request from "./request.ts";
import { Stage } from "./stage.ts";

const homelab = new Homelab(document.documentElement.dataset.keyhole ?? "", document.documentElement.dataset.lines ?? "");
const parts = all(".card[data-zone]").map(({ dataset: d }) => ({ id: d.part!, title: d.title!, zone: d.zone!, space: d.space!, pods: words(d.pods), usual: Number(d.usual), logo: d.logo!, face: d.face!, signs: Object.fromEntries(words(d.signs).map((s) => s.split("="))), address: d.address! }));
const names = Object.fromEntries(all("#contents-key i").map((i) => [i.dataset.color!, i.dataset.name!]));
const stage = new Stage(get<HTMLCanvasElement>("model"), homelab, parts, names);

for (const chapter of [cards, reader, laptops, layers, asleep, request, brain, pull, guards, lines, log, facts]) chapter.begin(homelab, stage);

const links = all<HTMLAnchorElement>("#contents a"), contents = get("contents");
stage.moved.push((here) => {
  // While somebody breaks something, one question after the other says whether it's still there.
  homelab.ask(here === "pull");
  homelab.read(here === "lines" || here === "guards");
  const section = all("[data-scene]").find((s) => s.dataset.scene === here)!;
  // The two laptops have chapters of their own, and only one line in the list.
  const line = links.find((a) => a.hash === `#${section.id}`) ?? (section.dataset.machine ? links[0] : undefined);
  for (const a of links) if (a === line) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
});
contents.addEventListener("click", (e) => { if ((e.target as Element).closest("a")) contents.hidePopover(); });
homelab.answered(({ at, lamp }) => {
  if (stage.here === "pull") stage.send({ path: stage.way(lamp), from: performance.now() - Math.min(150, Date.now() - at), lasts: 1100, kind: "question", back: true, lost: lamp === null });
});

const line = get("status"), text = line.querySelector("span")!;
const tell = () => {
  const { good, bad, text: words } = status(homelab.news, Date.now());
  line.dataset.state = bad ? "bad" : good ? "good" : "unknown";
  say(text, words);
};
homelab.hear(tell);
setInterval(tell, 1000);

document.addEventListener("visibilitychange", () => homelab.watch(!document.hidden));
homelab.watch(!document.hidden);
