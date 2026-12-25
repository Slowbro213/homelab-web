// The strip along the top: whether the line is good, what time it is, and the light.
import { isOld, type News } from "./connection.ts";
import { get, say } from "./dom.ts";
import { many } from "./words.ts";

const lamp = get("link-lamp"), text = get("link-text"), clock = get("clock"), light = get("light");
const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Tirane", hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function status(news: News, now: number): { good: boolean; text: string } {
  if (news.there === null) return { good: false, text: "Looking for the homelab" };
  if (!news.there) return { good: false, text: "My homelab doesn't answer" };
  if (news.looked === null) return { good: false, text: "Nobody has looked at the homelab yet" };
  const ago = Math.max(0, Math.round((now - news.looked) / 1000));
  if (isOld(news, now)) return { good: false, text: `The last reading is ${many(Math.round(ago / 60), "minute")} old` };
  const company = news.here && news.here > 1 ? `, and ${news.here} of you are watching` : "";
  return { good: true, text: `${news.panel?.pretend ? "Made up" : "Live"}, ${ago < 2 ? "just now" : `${ago} seconds ago`}${company}` };
}

export function tick(news: News) {
  const { good, text: words } = status(news, Date.now());
  lamp.className = `lamp round ${good ? "on" : news.there === null ? "starting" : "trouble on"}`;
  say(text, words);
  say(clock, time.format(Date.now() + news.ahead));
}

const dark = matchMedia("(prefers-color-scheme: dark)");
const root = document.documentElement;
const isOn = () => root.dataset.light ? root.dataset.light === "on" : !dark.matches;
const showLight = () => light.setAttribute("aria-checked", `${isOn()}`);
light.addEventListener("click", () => {
  root.dataset.light = isOn() ? "off" : "on";
  try { localStorage.setItem("light", root.dataset.light); } catch { /* it'll follow the system next time */ }
  showLight();
});
dark.addEventListener("change", showLight);
showLight();
