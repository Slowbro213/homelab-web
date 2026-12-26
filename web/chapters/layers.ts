// The layers on top of the laptops: how much of each part there is right now.
import { isOld } from "../live/connection.ts";
import type { Homelab } from "../live/homelab.ts";
import { summary } from "../live/pods.ts";
import { all, get, say } from "./dom.ts";
import type { Stage } from "./stage.ts";

export function begin(homelab: Homelab, stage: Stage) {
  const chips = all<HTMLButtonElement>(".layer .chips button"), sum = get("sum");
  homelab.hear((news) => {
    const known = news.panel && !isOld(news, Date.now());
    say(sum, known ? summary(news.panel!) : news.there === null ? "" : "Right now nobody can say what runs where, so the places are empty.");
    for (const chip of chips) {
      const it = stage.shares.get(chip.dataset.part!), n = it?.pods.filter((p) => p.state !== "stopping").length ?? 0;
      say(chip.querySelector("span")!, !known || !it || it.sealed ? "" : n ? `${n}` : it.asleep.length ? "asleep" : "0");
      chip.toggleAttribute("data-nobody", !!known && !n);
    }
  });
}
