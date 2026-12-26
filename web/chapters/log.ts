// The log book. Whatever an entry is about can be seen in the drawing while it's open.
import type { Homelab } from "../live/homelab.ts";
import { all, words } from "./dom.ts";
import type { Stage } from "./stage.ts";

export function begin(_: Homelab, stage: Stage) {
  const entries = all<HTMLDetailsElement>("#book details");
  const show = () => {
    const open = entries.find((e) => e.open);
    if (stage.here === "log") stage.point(open ? words(open.dataset.parts) : null);
  };
  for (const entry of entries) entry.addEventListener("toggle", show);
  stage.moved.push(show);
}
