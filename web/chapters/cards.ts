// The cards about single parts. A name in the text opens one, and so does a tap on the drawing.
import { isOld } from "../live/connection.ts";
import type { Homelab } from "../live/homelab.ts";
import { rows, size, span, where } from "../live/pods.ts";
import { many } from "../live/words.ts";
import { all, get, make, say, wide, words } from "./dom.ts";
import type { Stage } from "./stage.ts";

/** What the focus goes back to when a card closes. */
export const back: { to: HTMLElement | null } = { to: null };

export function begin(homelab: Homelab, stage: Stage) {
  const cards = new Map(all(".card[data-part]").map((c) => [c.dataset.part!, c])), chips = all<HTMLButtonElement>(".chips [data-part]"), drawing = get("stage");
  const rules = [...cards].flatMap(([from, { dataset }]) => words(dataset.asks).map((to) => ({ from, to })));
  let open: HTMLElement | null = null, handed = false;

  /** On a wide screen, a card lies on the text and not on the names in it, so that one can go from one to the next. */
  const place = (card: HTMLElement) => {
    // At the top of the page on a phone the drawing is in the lower half, so the card has to be above it.
    card.toggleAttribute("data-above", drawing.getBoundingClientRect().top > innerHeight * 0.2);
    const names = all(`[data-scene="${stage.here}"] > .chips`)[0]?.getBoundingClientRect(), above = names?.top ?? 0, below = innerHeight - (names?.bottom ?? innerHeight), room = Math.max(above, below);
    const beside = wide.matches && room > 260 && room < innerHeight;
    card.toggleAttribute("data-below", beside && below > above);
    card.style.setProperty("--from", beside ? `${below > above ? names!.bottom : innerHeight - names!.top}px` : "");
    card.style.setProperty("--room", beside ? `${room}px` : "");
  };
  const tell = () => {
    const now = Date.now(), { news } = homelab, share = open && stage.shares.get(open.dataset.part!);
    if (!open || !open.dataset.zone) return;
    const known = share && news.panel && !isOld(news, now), list = known ? rows(share.pods.filter((p) => p.state !== "stopping")) : [];
    say(open.querySelector(".where")!, known ? where(share) : "I can't tell where it is right now.");
    const pods = open.querySelector<HTMLElement>(".pods")!;
    pods.hidden = !list.length;
    say(pods.querySelector("summary")!, many(list.reduce((n, r) => n + r.pods.length, 0), "pod"));
    pods.querySelector("ul")!.replaceChildren(...list.map((r) => make("li", "", make("b", "", r.name), " ", make("small", "", [
      r.pods.length > 1 ? many(r.pods.length, "copy", "copies") : "", size(r.memory), r.since === null ? "" : `for ${span(now / 1000 - r.since)}`, r.restarts ? many(r.restarts, "restart") : "",
    ].filter(Boolean).join(", ")))));
  };

  for (const card of all(".card")) {
    const id = card.dataset.part;
    // They'd close by themselves when somebody turns the drawing, and that's when they're needed.
    card.popover = "manual";
    card.addEventListener("beforetoggle", (e) => {
      const focus = document.activeElement as HTMLElement | null, inside = !!focus?.closest(".card");
      if ((e as ToggleEvent).newState === "open") {
        const before = open;
        open = card;
        handed = inside;
        if (!inside) back.to = focus;
        before?.hidePopover();
        place(card);
        card.scrollTop = 0;
        tell();
        // Whatever isn't about a part says itself what there's to see.
        stage.choose(id ?? "", card.dataset.title, rules.filter((r) => r.from === id || r.to === id));
      } else if (open === card) {
        open = null;
        // Whoever uses a keyboard goes on where they were before.
        if (inside) back.to?.focus({ preventScroll: true });
        stage.choose("");
      }
      for (const chip of chips) chip.setAttribute("aria-expanded", `${chip.dataset.part === open?.dataset.part}`);
    });
    // The focus was in another card, and that one is gone.
    card.addEventListener("toggle", (e) => { if ((e as ToggleEvent).newState === "open" && handed) card.querySelector<HTMLElement>(".close")!.focus(); });
  }
  const close = () => open?.hidePopover();
  addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  // A card also has to go when its link leads to the chapter that's on the screen already.
  get("cards").addEventListener("click", (e) => { if ((e.target as Element).closest('a[href^="#"]')) close(); });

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
