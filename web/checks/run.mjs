// Tries the site out in a real browser, against homelabs that are made up.
//
//   node web/checks/run.mjs                  everything
//   node web/checks/run.mjs drawing press    only these
//   PICTURES=/tmp/x node web/checks/run.mjs  and leaves pictures there
//
// It needs Go, Firefox, and keyhole's repo. KEYHOLE is its folder if it isn't ../../Gitea/keyhole.
// With the path of a Chromium in CHROMIUM, it uses that one instead of Firefox.
import { isDeepStrictEqual } from "node:util";
import { openChromium } from "./chromium.mjs";
import { openFirefox } from "./firefox.mjs";
import { build, start, stop } from "./homelab.mjs";

const all = ["page", "drawing", "request", "press", "states", "guards", "lines", "rest", "keys", "plain", "calm"];
const chosen = process.argv.length > 2 ? process.argv.slice(2) : all, pictures = process.env.PICTURES;
const unknown = chosen.filter((name) => !all.includes(name));
if (unknown.length) throw new Error(`There's no check called ${unknown.join(" or ")}. There are ${all.join(", ")}.`);

const openBrowser = (how) => process.env.CHROMIUM ? openChromium(process.env.CHROMIUM, how) : openFirefox(how);
let failed = 0;

// Browsers that may be open for visitors at the same time.
let places = 10;
const waiting = [];

/** Lets a visitor do something in a browser of their own. Clicks only get through in one window of each. */
async function visitor(width, height, what, how) {
  if (places > 0) places--; else await new Promise((go) => waiting.push(go));
  const browser = await openBrowser(how);
  try {
    return await what(await browser.open(width, height), browser);
  } finally {
    await browser.close();
    if (waiting.length) waiting.shift()(); else places++;
  }
}

async function check(name) {
  const problems = [], from = Date.now(), browsers = [];
  let count = 0;
  /** Notes a problem if a result isn't what it should be. A pattern has to match. */
  const expect = (what, got, want) => {
    count++;
    if (want instanceof RegExp ? !want.test(got) : !isDeepStrictEqual(got, want)) problems.push(`${what}: ${JSON.stringify(got)}, not ${want instanceof RegExp ? want : JSON.stringify(want)}`);
  };
  const open = async (how) => {
    const browser = await openBrowser(how);
    browsers.push(browser);
    return browser;
  };
  try {
    const { default: run } = await import(`./${name}.mjs`);
    // Some of that time it may wait for a place.
    const patience = new Promise((_, give) => setTimeout(() => give(new Error("this takes too long")), 90_000).unref());
    const work = run({ open, visitor, start, expect, picture: (tab, file, origin) => pictures ? tab.picture(`${pictures}/${name}-${file}.png`, origin) : undefined });
    work.catch(() => {}); // it's reported below, or came too late
    await Promise.race([work, patience]);
  } catch (error) {
    problems.push(error.stack ?? `${error}`);
  }
  if (!count) problems.push("nothing was looked at");
  await Promise.all(browsers.map((b) => b.close()));
  failed += problems.length;
  console.log(`${problems.length ? "FAILED" : "ok    "} ${name}: ${count} things in ${Math.round((Date.now() - from) / 1000)} s`);
  for (const p of problems) console.log(`  ${p}`);
}

try {
  await build();
  await Promise.all(chosen.map(check));
} finally {
  await stop();
}
process.exitCode = failed ? 1 : 0;
