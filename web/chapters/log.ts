// The log book. Whatever an entry is about can be seen in the drawing while it's open.
// Several can be open: closing the others would pull the page away under the finger.
import type { Homelab } from "../live/homelab.ts";
import { all, words } from "./dom.ts";
import type { Stage } from "./stage.ts";

export function begin(_: Homelab, stage: Stage) {
  const entries = all<HTMLDetailsElement>("#book details");
  let last: HTMLDetailsElement | undefined;
  const show = () => {
    if (stage.here === "log") stage.point(last ? words(last.dataset.parts) : null);
  };
  for (const entry of entries) entry.addEventListener("toggle", () => {
    last = entry.open ? entry : last === entry ? entries.find((e) => e.open) : last;
    show();
  });
  stage.moved.push(show);
}
