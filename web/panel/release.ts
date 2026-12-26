// What Argo CD has changed lately.
import { isOld, type News } from "./connection.ts";
import { get, make } from "./dom.ts";
import { span } from "./pods.ts";
import type { Change } from "./protocol.ts";

const list = get("changes");
let shown = "";

/** Where anyone can look a commit up. */
export function address({ commit, repo }: Change): string | null {
  if (!commit || !repo) return null;
  return repo === "homelab" ? `https://github.com/Slowbro213/homelab/commit/${commit}` : `https://git.thanaspapa.com/thanas-papa/${repo}/commit/${commit}`;
}

export function show(news: News) {
  const good = news.there && news.panel && !isOld(news, Date.now());
  const lines = good ? news.panel!.facts.changes.map((c) => ({ ago: `${span(news.panel!.now - c.at)} ago`, app: c.app, link: address(c), commit: c.commit ?? "" })) : [];
  const now = JSON.stringify(lines);
  if (now === shown) return;
  shown = now;
  if (!lines.length) return list.replaceChildren(make("li", "none", "Argo CD's last changes get written down here."));
  list.replaceChildren(...lines.map(({ ago, app, link, commit }) => {
    const line = make("li", "", make("time", "", ago), make("span", "", app));
    if (link) {
      const a = make("a", "mono", commit);
      a.href = link;
      line.append(a);
    }
    return line;
  }));
}
