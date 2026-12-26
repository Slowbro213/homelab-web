// The end: a few numbers about all of it, and everything back in its place.
import { isOld } from "../live/connection.ts";
import type { Homelab } from "../live/homelab.ts";
import { span } from "../live/pods.ts";
import { many } from "../live/words.ts";
import { get, say } from "./dom.ts";
import type { Stage } from "./stage.ts";

export function begin(homelab: Homelab, stage: Stage) {
  const text = get("facts"), key = get("together");
  let closed = false;
  const close = (now: boolean) => {
    stage.close(closed = now);
    say(key, closed ? "Take it apart again" : "Put it back together");
  };
  key.addEventListener("click", () => close(!closed));
  stage.moved.push(() => close(false));
  homelab.hear((news) => {
    if (!news.panel || isOld(news, Date.now())) return say(text, "");
    const { facts: { apps, synced, volumes, rules, backup }, parts, others, now } = news.panel, pods = parts.flatMap((p) => p.pods).filter((p) => p.state !== "stopping").length + others;
    say(text, [
      `That's ${many(pods, "pod")} right now, including the hidden ones.`,
      apps === null ? "" : `Git describes them as ${many(apps, "app")}${synced === null ? "" : synced === apps ? ", and all of them match" : `, and ${synced} of them match`}.`,
      volumes === null || rules === null ? "" : `They have ${many(volumes, "disk")} between them, and ${rules} rules about who may talk to whom.`,
      backup === null ? "" : `The last good backup of the cluster went out ${span(now - backup)} ago.`,
    ].filter(Boolean).join(" "));
  });
}
