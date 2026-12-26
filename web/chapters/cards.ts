// The cards about single parts. A name in the text opens one, and so does a tap on the drawing.
import { isOld } from "../live/connection.ts";
import type { Homelab } from "../live/homelab.ts";
import { rows, size, span, where } from "../live/pods.ts";
import { many } from "../live/words.ts";
import { all, get, make, say, words } from "./dom.ts";
import type { Stage } from "./stage.ts";

export function begin(homelab: Homelab, stage: Stage) {
  const cards = new Map(all(".card").map((c) => [c.dataset.part!, c])), chips = all<HTMLButtonElement>(".chips button"), drawing = get("stage");
  const rules = [...cards].flatMap(([from, { dataset }]) => words(dataset.asks).map((to) => ({ from, to })));
  let open: HTMLElement | null = null;

  const tell = () => {
    const now = Date.now(), { news } = homelab, share = open && stage.shares.get(open.dataset.part!);
    if (!open || !open.dataset.zone) return;
    const known = share && news.panel && !isOld(news, now), list = known ? rows(share.pods.filter((p) => p.state !== "stopping")) : [];
    say(open.querySelector(".where")!, known ? where(share) : "Nobody can say where it is right now.");
    const pods = open.querySelector<HTMLElement>(".pods")!;
    pods.hidden = !list.length;
    say(pods.querySelector("summary")!, many(list.reduce((n, r) => n + r.pods.length, 0), "pod"));
    pods.querySelector("ul")!.replaceChildren(...list.map((r) => make("li", "", make("b", "", r.name), " ", make("small", "", [
      r.pods.length > 1 ? many(r.pods.length, "copy", "copies") : "", size(r.memory), r.since === null ? "" : `for ${span(now / 1000 - r.since)}`, r.restarts ? many(r.restarts, "restart") : "",
    ].filter(Boolean).join(", ")))));
  };

  for (const [id, card] of cards) {
    // They'd close by themselves when somebody turns the drawing, and that's when they're needed.
    card.popover = "manual";
    card.addEventListener("beforetoggle", (e) => {
      if ((e as ToggleEvent).newState !== "open") return;
      const before = open;
      open = card;
      before?.hidePopover();
      // At the top of the page the drawing is in the lower half, so the card has to be above it.
      card.toggleAttribute("data-above", drawing.getBoundingClientRect().top > innerHeight * 0.2);
      card.scrollTop = 0;
      tell();
      stage.choose(id, card.dataset.title, rules.filter((r) => r.from === id || r.to === id));
      for (const chip of chips) chip.setAttribute("aria-expanded", `${chip.dataset.part === id}`);
    });
    card.addEventListener("toggle", (e) => {
      if ((e as ToggleEvent).newState === "open" || open !== card) return;
      open = null;
      stage.choose("");
      for (const chip of chips) chip.setAttribute("aria-expanded", "false");
    });
  }
  const close = () => open?.hidePopover();
  addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

  stage.tapped = (part) => {
    const card = cards.get(part);
    if (card) return card === open ? close() : card.showPopover();
    close();
    // The laptops have a chapter instead of a card.
    if (part) document.getElementById(part)?.scrollIntoView();
  };
  // A card about something from another chapter would only be in the way.
  stage.moved.push(close);
  homelab.hear(tell);
}
