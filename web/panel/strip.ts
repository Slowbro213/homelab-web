// The strip along the top: whether the line is good, what time it is, and the light.
import type { News } from "./connection.ts";
import { get, say } from "./dom.ts";
import { status } from "./words.ts";

const lamp = get("link-lamp"), text = get("link-text"), clock = get("clock"), light = get("light");
const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Tirane", hour: "2-digit", minute: "2-digit", second: "2-digit" });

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
