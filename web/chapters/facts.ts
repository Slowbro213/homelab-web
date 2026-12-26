// A few numbers about all of it.
import { isOld } from "../live/connection.ts";
import type { Homelab } from "../live/homelab.ts";
import { span } from "../live/pods.ts";
import { many } from "../live/words.ts";
import { get, say } from "./dom.ts";

export function begin(homelab: Homelab) {
  const text = get("facts");
  homelab.hear((news) => {
    if (!news.panel || isOld(news, Date.now())) return say(text, "");
    const { facts: { apps, synced, volumes, rules, backup }, parts, others, now } = news.panel, pods = parts.flatMap((p) => p.pods).filter((p) => p.state !== "stopping").length + others;
    say(text, [
      `Right now that's ${many(pods, "pod")}, with the hidden ones.`,
      apps === null ? "" : `Git describes them as ${many(apps, "app")}${synced === null ? "" : synced === apps ? ", and all of them match" : `, and ${synced} of them match`}.`,
      volumes === null || rules === null ? "" : `They have ${many(volumes, "disk")} between them, and ${rules} rules about who may talk to whom.`,
      backup === null ? "" : `The last good backup of the cluster went out ${span(now - backup)} ago.`,
    ].filter(Boolean).join(" "));
  });
}
