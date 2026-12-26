// Connects every instrument on the panel with keyhole.
import { Connection, type News } from "./connection.ts";
import * as asleep from "./asleep.ts";
import * as gate from "./gate.ts";
import * as happened from "./happened.ts";
import "./log.ts";
import * as machines from "./machines.ts";
import * as map from "./map.ts";
import { play, stop, type Played } from "./player.ts";
import * as press from "./press.ts";
import * as recorder from "./recorder.ts";
import * as release from "./release.ts";
import * as strip from "./strip.ts";
import * as way from "./way.ts";

const keyhole = document.documentElement.dataset.keyhole ?? "";
document.documentElement.classList.add("on");

function show(news: News) {
  recorder.show(news);
  press.show(news);
  happened.show(news);
  map.show(news);
  machines.show(news);
  gate.show(news);
  asleep.show(news);
  release.show(news);
  strip.tick(news);
}

let played: Played | null = null;
const tell = () => show(played ? { ...line.news, ...played, boxAt: Date.now() } : line.news);
const line = new Connection(keyhole, ({ there }) => {
  if (there) {
    stop();
    played = null;
  }
  tell();
});
press.connect(keyhole, (what) => play(what, (now) => { played = now; tell(); }, recorder.hear));
machines.connect(keyhole);
way.begin();
gate.connect(keyhole);
document.addEventListener("visibilitychange", () => line.watch(!document.hidden));
line.watch(!document.hidden);
setInterval(() => strip.tick(line.news), 1000);
strip.tick(line.news);
