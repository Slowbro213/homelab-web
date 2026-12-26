// Shows a request to the guards, and what they think of it.
import type { Homelab } from "../live/homelab.ts";
import { guards, path, summary } from "../live/verdict.ts";
import { many } from "../live/words.ts";
import { draw, Request } from "../model/guards.ts";
import { all, calm, get, make } from "./dom.ts";
import type { Stage } from "./stage.ts";

export function begin(homelab: Homelab, stage: Stage) {
  const form = get<HTMLFormElement>("wishes"), key = form.querySelector<HTMLButtonElement>("button[type=submit]")!, text = get("verdict"), ways = Number(get("guards").dataset.ways);
  const tried = new Set<string>(), request = new Request(calm.matches), wishes = () => all<HTMLInputElement>("input:checked", form).map((i) => i.value);
  let busy = false, turn = 0;
  const only = (words: string) => text.replaceChildren(make("p", "", words));

  stage.model.extra = (pen, model) => { if (model.now.gates > 0.02) draw(pen, model, request); };
  stage.before.push((now) => stage.here === "guards" && request.move(now));

  form.addEventListener("change", () => {
    turn++;
    request.pack(wishes());
    only("The guards haven't seen this one yet.");
    stage.wake();
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    if (homelab.news.there !== true || !homelab.news.box?.glove) return only("I can't reach the guards right now.");
    busy = true;
    key.setAttribute("aria-disabled", "true");
    const mine = ++turn, wanted = wishes(), wish = path(wanted);
    request.pack(wanted);
    request.ask();
    only("They're looking at it.");
    stage.wake();
    const verdict = await homelab.gate(wanted);
    if (mine === turn) {
      if (typeof verdict === "string") {
        request.pack(wanted);
        only(verdict);
      } else {
        tried.add(wish);
        await request.hear(verdict.result === "passed" ? guards.length : guards.indexOf(verdict.by as (typeof guards)[number]), () => stage.wake());
        if (mine === turn) text.replaceChildren(
          make("p", "", summary(verdict)),
          ...verdict.reasons.length ? [make("ul", "", ...verdict.reasons.map((r) => make("li", "", make("b", "", r.rule), r.text)))] : [],
          make("p", "quiet", `You've tried ${many(tried.size, "way")} out of ${ways}.`),
        );
      }
    }
    busy = false;
    key.removeAttribute("aria-disabled");
  });
}
