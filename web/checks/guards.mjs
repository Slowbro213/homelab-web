// Tries to get a request past the guards.
import { chapter, settle } from "./homelab.mjs";

const switches = ["memory", "root", "privileged", "disk", "network", "latest"];

export default async function ({ visitor, start, expect, picture }) {
  await Promise.all([
    [[], /^It got past all three, in \d+ ms\./],
    [["memory"], /^Stopped by the limits after .*64Gi/],
    [["root", "network"], /^Stopped by Pod Security after /],
    [["privileged"], /^Stopped by Pod Security after .*privileged/],
    [["disk"], /^Stopped by Pod Security after .*hostPath/],
    [["latest"], /^Stopped by Kyverno after /],
    [switches, /^Stopped by the limits after /],
  ].map(([on, verdict], i) => visitor(...(i % 2 ? [390, 844] : [1440, 900]), async (tab) => {
    const { address } = await start(), name = on.join("+") || "nothing";
    await settle(tab, address);
    await chapter(tab, "guards");
    const toggle = async (id) => {
      const was = await tab.run((id) => document.querySelector(`#wishes [value="${id}"]`).checked, id);
      await tab.clickOn(`#wishes label:has([value="${id}"])`);
      await tab.until((id, was) => document.querySelector(`#wishes [value="${id}"]`).checked !== was, id, was);
    };
    for (const id of on) await toggle(id);
    // The request on the paper is the one that gets sent.
    await tab.clickOn(".manifest summary");
    const paper = await tab.run(() => [...document.querySelectorAll(".manifest span")].filter((e) => e.checkVisibility()).map((e) => e.textContent).join(""));
    for (const [id, line] of Object.entries({ memory: "memory: 64Gi", root: "runAsUser: 0", privileged: "privileged: true", disk: "hostPath:", network: "hostNetwork: true", latest: ":latest" })) {
      expect(`${name}: "${line}" is on the paper`, paper.includes(line), on.includes(id));
    }
    await tab.clickOn("#wishes button");
    const said = await tab.until(() => /You've tried/.test(document.querySelector("#verdict").textContent) && document.querySelector("#verdict").textContent);
    expect(`${name}: the verdict`, said, verdict);
    expect(`${name}: how many ways`, said, /You've tried 1 way out of 64\.$/);
    await chapter(tab, "guards");
    await picture(tab, name);

    await toggle("root");
    expect(`${name}: after another switch`, await tab.run(() => document.querySelector("#verdict").textContent), "The guards haven't seen this one yet.");
    if (on.length) return;
    // Somebody at the same address can't stop.
    await tab.run(async () => { for (let i = 0; i < 8; i++) await fetch(`${document.documentElement.dataset.keyhole}/gate/none`, { method: "POST" }); });
    await tab.clickOn("#wishes button");
    expect("too often", await tab.until(() => !/looking at it/.test(document.querySelector("#verdict").textContent) && document.querySelector("#verdict").textContent), /^(The guards need a moment|One thing after the other)\.$/);
  })));
}
