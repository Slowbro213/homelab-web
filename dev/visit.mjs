// Visits the copy that copy.sh made in a real browser, presses the button, and says what
// the page told. Everybody only gets a few turns, so all five take a minute and a half.
//
//   node dev/visit.mjs one all new bad drift
//   PICTURES=/tmp/x node dev/visit.mjs all        and leaves pictures there
import { openFirefox, sleep } from "../web/checks/firefox.mjs";

const page = process.env.SITE ?? "http://homelab.localhost:8088", pictures = process.env.PICTURES;
const titles = { one: "One lamp", all: "All lamps", new: "New version", bad: "Broken version", drift: "Behind Git's back" };
const chosen = process.argv.slice(2);
if (!chosen.length || chosen.some((what) => !titles[what])) throw new Error(`Say which ones: ${Object.keys(titles).join(", ")}`);

const said = (id) => document.querySelector(id).textContent.trim();

async function patiently(tab, seconds, code, ...values) {
  for (const end = Date.now() + seconds * 1000; ; await sleep(250)) {
    const result = await tab.run(code, ...values);
    if (result) return result;
    if (Date.now() > end) throw new Error(`after ${seconds} s, the button says "${await tab.run(said, "#ready")}: ${await tab.run(said, "#what")}"`);
  }
}

const browser = await openFirefox();
try {
  const tab = await browser.open(1440, 1000);
  await tab.go(page);
  for (const what of chosen) {
    await patiently(tab, 30, () => document.querySelector("#ready").textContent !== "One moment");
    await tab.clickOn("#selector label", titles[what]);
    for (;;) {
      await patiently(tab, 30, () => document.querySelector("#ready").textContent === "Ready");
      await tab.clickOn("#press");
      await tab.clickOn("#press");
      // Whoever has had enough turns has to wait, and is told so.
      if (await patiently(tab, 10, () => /^(Working|Not now)$/.exec(document.querySelector("#ready").textContent)?.[0]) === "Working") break;
    }
    const report = await patiently(tab, 100, (title) => {
      const text = document.querySelector("#report").textContent;
      return text.startsWith(`${title}: `) && /until all was well|really went wrong/.test(text) && text;
    }, titles[what]);
    console.log(`\n${await tab.run(said, "#story-title")}`);
    console.log(await tab.run(() => [...document.querySelectorAll("#story li")].map((li) => `  ${[...li.children].map((e) => [...e.childNodes].map((n) => n.textContent).join(" ")).join("  ")}`).join("\n")));
    console.log(`→ ${report}`);
    if (pictures) await tab.picture(`${pictures}/${what}.png`);
    if (/went wrong/.test(report)) process.exitCode = 1;
  }
} finally {
  await browser.close();
}
