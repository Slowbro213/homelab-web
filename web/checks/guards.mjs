// Tries to get a request past the guards.
import { settle } from "./homelab.mjs";

const switches = ["memory", "root", "privileged", "disk", "network", "latest"];

export default async function ({ visitor, start, expect, picture }) {
  await Promise.all([
    [[], ["let it pass", "let it pass", "let it pass"], /^It got past all three/],
    [["memory"], ["stopped it", "wasn't asked", "wasn't asked"], /^Stopped by the limits .*64Gi/],
    [["root", "network"], ["let it pass", "stopped it", "wasn't asked"], /^Stopped by Pod Security/],
    [["privileged"], ["let it pass", "stopped it", "wasn't asked"], /^Stopped by Pod Security .*privileged/],
    [["disk"], ["let it pass", "stopped it", "wasn't asked"], /^Stopped by Pod Security .*hostPath/],
    [["latest"], ["let it pass", "let it pass", "stopped it"], /^Stopped by Kyverno/],
    [switches, ["stopped it", "wasn't asked", "wasn't asked"], /^Stopped by the limits/],
  ].map(([on, panes, verdict], i) => visitor(...(i % 2 ? [390, 844] : [1440, 900]), async (tab) => {
    const { address } = await start(), name = on.join("+") || "nothing";
    await settle(tab, address);
    const toggle = async (id) => {
      const was = await tab.run((id) => document.querySelector(`#wishes [value="${id}"]`).checked, id);
      await tab.clickOn(`.wish:has([value="${id}"])`);
      await tab.until((id, was) => document.querySelector(`#wishes [value="${id}"]`).checked !== was, id, was);
    };
    for (const id of on) await toggle(id);
    // The request on the paper is the one that gets sent.
    const paper = await tab.run(() => [...document.querySelectorAll(".manifest span")].filter((e) => e.checkVisibility()).map((e) => e.textContent).join(""));
    for (const [id, line] of Object.entries({ memory: "memory: 64Gi", root: "runAsUser: 0", privileged: "privileged: true", disk: "hostPath:", network: "hostNetwork: true", latest: ":latest" })) {
      expect(`${name}: "${line}" is on the paper`, paper.includes(line), on.includes(id));
    }
    await tab.clickOn("#wishes button");
    const said = await tab.until(() => {
      const verdict = document.querySelector("#verdict").textContent;
      return /You've tried/.test(verdict) && { verdict, panes: [...document.querySelectorAll("#windows span")].map((s) => s.textContent) };
    });
    expect(`${name}: the windows`, said.panes, panes);
    expect(`${name}: the verdict`, said.verdict, verdict);
    expect(`${name}: how many ways`, said.verdict, /You've tried 1 way out of 64\.$/);
    await picture(tab, name);

    await toggle("root");
    expect(`${name}: after another switch`, await tab.run(() => [document.querySelector("#verdict").textContent, document.querySelectorAll("#windows .lit").length]), ["The guards haven't seen this one yet.", 0]);
    if (on.length) return;
    // Somebody who can't stop gets told to.
    for (let i = 0; i < 7; i++) {
      await tab.clickOn("#wishes button");
      await tab.until(() => !document.querySelector("#wishes button").ariaDisabled);
    }
    expect("too often", await tab.run(() => document.querySelector("#verdict").textContent), /^The guards need a moment\.$/);
  })));
}
