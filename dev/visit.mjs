// Visits the copy that copy.sh made in a real browser, breaks the three, and says what the
// page told. Everybody only gets a few turns, so all five take a minute and a half.
//
//   node dev/visit.mjs one all new bad drift
//   PICTURES=/tmp/x node dev/visit.mjs all        and leaves pictures there
import { openFirefox, sleep } from "../web/checks/firefox.mjs";

const page = process.env.SITE ?? "http://homelab.localhost:8088", pictures = process.env.PICTURES;
const all = ["one", "all", "new", "bad", "drift"], chosen = process.argv.slice(2);
if (!chosen.length || chosen.some((what) => !all.includes(what))) throw new Error(`Say which ones: ${all.join(", ")}`);

async function patiently(tab, seconds, code, ...values) {
  for (const end = Date.now() + seconds * 1000; ; await sleep(250)) {
    const result = await tab.run(code, ...values);
    if (result) return result;
    if (Date.now() > end) throw new Error(`after ${seconds} s, the page says "${await tab.run(() => document.querySelector("#plan").textContent)}"`);
  }
}

const browser = await openFirefox();
try {
  const tab = await browser.open(1440, 1000);
  await tab.go(`${page}/#pull`);
  for (const what of chosen) {
    for (;;) {
      await patiently(tab, 60, () => !document.querySelector('#pulls [aria-disabled="true"]'));
      const before = await tab.run(() => document.querySelector("#story").textContent);
      await tab.clickOn(`#pulls [data-do="${what}"]`);
      // Whoever has had enough turns has to wait, and is told so.
      const no = await patiently(tab, 10, (before) => /^Not/.exec(document.querySelector("#plan b")?.textContent)?.[0] ?? (document.querySelector("#story").textContent !== before && "Yes"), before);
      if (no === "Yes") break;
      await sleep(6000);
    }
    const report = await patiently(tab, 100, () => /after [\d.]+ seconds\.$|went wrong\.$/.test(document.querySelector("#plan b")?.textContent) && document.querySelector("#plan").textContent);
    console.log(`\n${await tab.run((what) => document.querySelector(`#pulls [data-do="${what}"]`).textContent, what)}`);
    console.log(await tab.run(() => [...document.querySelectorAll("#story li")].map((li) => `  ${[...li.children].map((e) => e.textContent).join("  ")}`).join("\n")));
    console.log(`→ ${report}`);
    if (pictures) await tab.picture(`${pictures}/${what}.png`);
    if (/went wrong/.test(report)) process.exitCode = 1;
  }
} finally {
  await browser.close();
}
