// What my PC tells the others, and how a change gets into the cluster.
import { isOld } from "../live/connection.ts";
import type { Homelab } from "../live/homelab.ts";
import type { Change } from "../live/protocol.ts";
import { ago } from "../live/words.ts";
import { all, calm, get, make } from "./dom.ts";
import type { Stage } from "./stage.ts";

/** The cables that an order takes, as they're called in the model. */
const cables: Record<string, string[]> = { nixos: ["nixos-tux", "nixos-cachyos"], git: ["git"], terraform: ["terraform", "terraform-tail"] };
const each = 2100;

export function begin(homelab: Homelab, stage: Stage) {
  // ---- three ways to say something ----
  const orders = all("#orders li"), play = (order: string) => {
    for (const cable of cables[order]!) for (let i = 0; i < 3; i++) stage.send({ path: stage.model.cable(cable), from: performance.now() + i * 240, lasts: 1250, kind: "change" });
  };
  const press = (order: string) => {
    for (const li of orders) li.querySelector("button")!.setAttribute("aria-pressed", `${li.dataset.order === order}`);
    stage.model.order = order;
    stage.wake();
    if (order) play(order);
  };
  for (const li of orders) li.querySelector("button")!.addEventListener("click", (e) => press((e.currentTarget as HTMLElement).ariaPressed === "true" ? "" : li.dataset.order!));

  // ---- one change, from the PC to a new pod ----
  const steps = all("#path li"), key = get<HTMLButtonElement>("send-change");
  let turn = 0;
  const at = (i: number) => {
    for (const [n, step] of steps.entries()) step.toggleAttribute("data-now", n === i);
    stage.point(i < 0 ? null : [steps[i]!.dataset.at!]);
  };
  const go = async () => {
    const mine = ++turn, stop = (i: number) => stage.pod(steps[i]!.dataset.at!, steps[i]!.dataset.pod);
    let follow = true;
    // Whoever scrolls by themselves wants to look at something else.
    for (const event of ["wheel", "touchmove"] as const) addEventListener(event, () => { follow = false; }, { once: true, passive: true });
    for (const i of steps.keys()) {
      at(i);
      if (follow) steps[i]!.scrollIntoView({ block: "nearest" });
      if (!calm.matches) stage.send({ path: i ? [stop(i - 1), stop(i)] : [...stage.model.cable("git").slice(0, 2), stop(0)], lasts: 800, kind: "change" });
      await new Promise((done) => setTimeout(done, each));
      if (mine !== turn) return;
    }
    at(-1);
  };
  key.addEventListener("click", () => void go());
  stage.moved.push((here) => {
    if (here !== "brain" && stage.model.order) press("");
    if (here !== "change") { turn++; for (const step of steps) step.removeAttribute("data-now"); }
    // The first time, each cable shows what goes through it.
    if (here === "brain" && !calm.matches) for (const order of Object.keys(cables)) play(order);
  });

  // ---- what Argo CD did lately ----
  const list = get("changes");
  let shown = "", last = Infinity;
  homelab.hear((news) => {
    const changes = news.panel && !isOld(news, Date.now()) ? news.panel.facts.changes.slice(0, 5) : [], newest = changes[0]?.at;
    if (newest) {
      // That's me, right now.
      if (newest > last) stage.send({ path: [...stage.model.cable("git"), stage.pod("argocd", "argocd-application-controller")], lasts: 1400, kind: "change" });
      last = newest;
    }
    const lines = changes.map((c) => ({ app: c.app, ago: ago(news.panel!.now * 1000, c.at * 1000), link: address(c) })), now = JSON.stringify(lines);
    if (now === shown) return;
    shown = now;
    if (!lines.length) return list.replaceChildren(make("li", "", "Nobody can say right now."));
    list.replaceChildren(...lines.map(({ app, ago, link }) => {
      const name = link ? make("a", "", app) : make("span", "", app);
      if (link) (name as HTMLAnchorElement).href = link;
      return make("li", "", name, make("time", "", ago));
    }));
  });
}

/** Where anyone can look a commit up. */
export function address({ commit, repo }: Change): string | null {
  if (!commit || !repo) return null;
  return repo === "homelab" ? `https://github.com/Slowbro213/homelab/commit/${commit}` : `https://git.thanaspapa.com/thanas-papa/${repo}/commit/${commit}`;
}
