// What the panel says when all isn't well.
import { sleep } from "./firefox.mjs";

const wanted = {
  healthy: { "#link-text": /^Made up, (just now|\d+ s ago)/, "#ready": /^Ready$/, "#map-count": /^1\d\d lamps are on\./, "#cachyos-now": /^On for/, "#tux-now": /^On for/, "#naps-count": /^\d of these 9 (is|are) asleep right now\.$/, "#changes": /ago/, "#report": /^Your browser asks/ },
  degraded: { "#link-text": /, but tux is down$/, "#ready": /^Ready$/, "#map-count": /everything runs on cachyos right now/, "#cachyos-now": /^On for/, "#tux-now": /^It's off, or it can't be reached\./, "#naps-count": /^\d of these 9 (is|are) asleep right now\.$/, "#changes": /ago/ },
  stale: { "#link-text": /^The last reading is \d+ minutes old$|^Made up, \d+ s ago/, "#ready": /^Ready$/ },
  unknown: { "#link-text": /^The last reading is \d+ minutes old$/, "#ready": /^Locked$/, "#map-count": /^Nobody can say/, "#cachyos-now": /^Nobody can say/, "#tux-now": /^Nobody can say/, "#naps-count": /^$/ },
  away: { "#link-text": /^My homelab doesn't answer$/, "#ready": /^Only a recording$/, "#map-count": /^Nobody can say/, "#cachyos-now": /^Nobody can say/, "#tux-now": /^Nobody can say/, "#naps-count": /^$/, "#report": /but nobody answers\.$/ },
};

export default async function ({ open, start, expect, picture }) {
  const browser = await open();
  const look = (tab) => tab.run((all) => all.map((s) => document.querySelector(s).textContent.trim()), Object.keys(wanted.healthy));
  await Promise.all(Object.entries(wanted).map(async ([state, texts]) => {
    const { address } = await start(state);
    const tab = await browser.open(1440, 900);
    await tab.go(address);
    await sleep(4500);
    const said = await look(tab), names = Object.keys(wanted.healthy);
    for (const [selector, want] of Object.entries(texts)) expect(`${state}: ${selector}`, said[names.indexOf(selector)], want);
    const lit = await tab.run(() => document.querySelectorAll("#wall .lamp.on").length);
    expect(`${state}: lamps on the wall`, state === "unknown" || state === "away" ? lit === 0 : lit > 90, true);
    // Nobody may take an old number for a new one.
    const numbers = await tab.run(() => [...document.querySelectorAll(".meter b, .tally .drums")].map((e) => e.textContent));
    if (state === "unknown" || state === "away") expect(`${state}: numbers`, numbers.filter((n) => /\d/.test(n)), []);
    // Unknown isn't zero. Without a value, the needle rests below its scale.
    expect(`${state}: needles`, await tab.run(() => [...document.querySelectorAll(".meter")].filter((m) => {
      const zero = m.querySelector("svg").getBoundingClientRect().top + 132, needle = m.querySelector("i").getBoundingClientRect();
      return /\d/.test(m.querySelector("b").textContent) === ((needle.top + needle.bottom) / 2 > zero + 4);
    }).map((m) => m.id)), []);
    if (state === "away") {
      await tab.clickOn("#wishes button");
      expect("away: the guards", await tab.until(() => /can't reach/.test(document.querySelector("#verdict").textContent)), true);
    }
    await picture(tab, state, "document");
    if (state === "away") {
      const said = () => tab.run(() => ({
        button: document.querySelector("#ready").textContent, label: document.querySelector("#press-text").textContent, line: document.querySelector("#link-text").textContent,
        recording: !document.querySelector("#recorded").hidden, lit: document.querySelectorAll("#sockets .lamp.on").length, wall: document.querySelectorAll("#wall .lamp.on").length,
      }));
      await tab.clickOn("#press");
      expect("away: one click", await said(), { button: "Only a recording", label: "Play the recording: one lamp", line: "My homelab doesn't answer", recording: false, lit: 0, wall: 0 });
      await tab.clickOn("#press");
      await sleep(600);
      expect("away: two clicks", await said(), { button: "Recording", label: "Play the recording: one lamp", line: "My homelab doesn't answer", recording: true, lit: 3, wall: 0 });
      expect("away: the report", await tab.until(() => /until all was well/.test(document.querySelector("#report").textContent) && document.querySelector("#report").textContent), /^One lamp, from a recording: [\d.]+ seconds .* I asked \d+ times in the meantime, and somebody answered every time\.$/);
      expect("away: the printout", await tab.run(() => [document.querySelector("#story-title").textContent, document.querySelector("#story li").innerText.replaceAll(/\s+/g, " ")]).then((all) => all.join(" | ")), /^One lamp, recorded .*on \w+ \d+, \d+ \| \+0\.00 s I ?pressed the button\.$/);
      await picture(tab, "recording");
      await tab.until(() => document.querySelector("#recorded").hidden);
      expect("away: afterwards", await said(), { button: "Only a recording", label: "Lift the cover off the red button", line: "My homelab doesn't answer", recording: false, lit: 0, wall: 0 });
      expect("away: the report stays", await tab.run(() => document.querySelector("#report").textContent), /^One lamp, from a recording/);
    }
  }));

  // So many people behind one address that there's no line left for this visitor.
  const { address, keyhole } = await start();
  const lines = await Promise.all(Array.from({ length: 20 }, async () => {
    const line = await fetch(`${keyhole}/live`, { headers: { Origin: address } });
    return line.ok ? line : null;
  }));
  expect("lines for everybody", lines.filter(Boolean).length, 20);
  const tab = await browser.open(1440, 900);
  await tab.go(address);
  expect("crowded: the button", await tab.until(() => document.querySelector("#ready").textContent === "Too crowded"), true);
  expect("crowded: the lamps are there", await tab.until(() => document.querySelectorAll("#sockets .lamp.on").length === 3), true);
  await picture(tab, "crowded");
  for (const line of lines) await line?.body.cancel();
}
