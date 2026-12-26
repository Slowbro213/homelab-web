// For visitors who asked for less motion, nothing moves by itself.
import { sleep } from "./firefox.mjs";

/** Runs in the page: whatever is moving right now. */
function moving() {
  return [...new Set(document.getAnimations().filter((a) => a.playState === "running").map((a) => {
    const e = a.effect.target, frames = a.effect.getKeyframes(), what = [...new Set(frames.flatMap(Object.keys))].filter((k) => !["offset", "computedOffset", "easing", "composite"].includes(k));
    return `${e.tagName.toLowerCase()}#${e.id}.${e.className?.baseVal ?? e.className}${a.effect.pseudoElement ?? ""}: ${what}`;
  }))].filter((m) => !/: (opacity|color|background-?color|visibility)$/i.test(m));
}

export default async function ({ open, start, expect }) {
  const [browser, { address }] = await Promise.all([open({ calm: true }), start()]);
  const tab = await browser.open(1440, 900);
  await tab.go(address);
  expect("less motion was asked for", await tab.run(() => matchMedia("(prefers-reduced-motion: reduce)").matches), true);
  await tab.until(() => document.querySelector("#ready").textContent === "Ready");
  await tab.clickOn(".selector label", "All lamps");
  await tab.clickOn("#press");
  await tab.clickOn("#press");
  const seen = new Set();
  for (let i = 0; i < 40; i++) { for (const m of await tab.run(moving)) seen.add(m); await sleep(50); }
  for (const id of ["map", "machines", "way", "gate", "asleep", "log", "release"]) {
    await tab.run((id) => document.getElementById(id).scrollIntoView(), id);
    for (let i = 0; i < 8; i++) { for (const m of await tab.run(moving)) seen.add(`${id}: ${m}`); await sleep(50); }
  }
  expect("what moves anyway", [...seen], []);
}
