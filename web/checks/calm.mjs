// For visitors who asked for less motion, nothing moves by itself.
import { chapter } from "./homelab.mjs";
import { sleep } from "./firefox.mjs";

export default async function ({ visitor, start, expect }) {
  const { address } = await start();
  await visitor(1440, 900, async (tab) => {
    await tab.go(address);
    expect("less motion was asked for", await tab.run(() => matchMedia("(prefers-reduced-motion: reduce)").matches), true);
    await tab.until(() => document.querySelector("#status").dataset.state !== "unknown");
    for (const id of ["start", "tux", "cloudflare", "brain", "pull", "guards", "all"]) {
      await chapter(tab, id);
      await sleep(300);
      // The numbers in it may change every few seconds, but nothing may travel.
      expect(`how much moves at #${id}`, await tab.run(async () => {
        const seen = new Set();
        for (let i = 0; i < 12; i++) { seen.add(document.querySelector("#model").toDataURL()); await new Promise((next) => setTimeout(next, 100)); }
        return seen.size <= 2;
      }), true);
    }
    await chapter(tab, "keep");
    await sleep(300);
    await tab.clickOn(".chips button", "Vault");
    expect("what's animated", await tab.run(() => document.getAnimations().filter((a) => a.playState === "running").length), 0);
  }, { calm: true });
}
