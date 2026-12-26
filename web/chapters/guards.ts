// Shows a request to the guards, and what they think of it.
import type { Homelab } from "../live/homelab.ts";
import { when } from "../live/lines.ts";
import { guards, path, summary } from "../live/verdict.ts";
import { many } from "../live/words.ts";
import { draw, Request } from "../model/guards.ts";
import type { LogLine } from "../live/protocol.ts";
import { all, calm, get, make } from "./dom.ts";
import { fill, known, Slip } from "./kinds.ts";
import { read } from "./reader.ts";
import type { Stage } from "./stage.ts";

/** The lines about something that wasn't allowed, by whoever said no. */
const refusals = ["kyverno.blocked", "vault.refused", "k3s.refused", "sablier.refused"];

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
          ...verdict.line && known(verdict.line) ? [make("ul", "slips", original(verdict.line))] : [],
          make("p", "quiet", `You've tried ${many(tried.size, "way")} out of ${ways}.`),
        );
      }
    }
    busy = false;
    key.removeAttribute("aria-disabled");
  });

  // ---- what they write down ----

  /** Kubernetes's own answer to the last request. */
  const original = (line: LogLine) => {
    const slip = new Slip((line) => read({ lines: [line], backwards: true, turned: () => slip.button }, line));
    slip.show(line, "Read the original answer");
    return slip.item;
  };
  const list = get("minutes"), slips = refusals.map(() => new Slip((line) => read({ lines: shown, backwards: true, turned: (line) => {
    for (const { button, line: own } of slips) if (own && own === line) button.setAttribute("aria-current", "true"); else button.removeAttribute("aria-current");
    return slips.find((s) => s.line === line)?.button;
  } }, line)));
  // If somebody hasn't said no for a week, their place stays empty.
  const room = refusals.map(() => make("li"));
  let shown: LogLine[] = [];
  /** Each of them has a place of its own, and that doesn't change when somebody else says no. */
  const write = () => {
    const { logs } = homelab, before = shown;
    shown = refusals.flatMap((kind) => logs.lines.find((l) => l.kind === kind && known(l)) ?? []);
    for (const [i, line] of shown.entries()) {
      const slip = slips[i]!, news = slip.line && (slip.line.id !== line.id || slip.line.at !== line.at);
      slip.show(line, when(line, Date.now(), logs.recorded));
      if (news && before.length === shown.length && !calm.matches) slip.item.animate([{ backgroundColor: "#e3e6ea" }, { backgroundColor: "#e3e6ea00" }], { duration: 1800, easing: "ease-out" });
    }
    if (shown.length) fill(list, slips.map((s, i) => i < shown.length ? s.item : room[i]!));
  };
  list.append(...refusals.map(() => make("li", "blank")));
  homelab.written(write);
  setInterval(() => { if (stage.here === "guards" && shown.length) write(); }, 5000);
}
