// For visitors who asked for less motion, nothing moves by itself.
import { chapter, settle } from "./homelab.mjs";
import { sleep } from "./firefox.mjs";

const chapters = ["start", "tux", "cloudflare", "request", "brain", "pull", "guards", "lines", "all"];

export default async function ({ visitor, start, expect }) {
  const { address } = await start();
  const visit = (what) => visitor(1440, 900, async (tab) => {
    await settle(tab, address);
    await what(tab);
  }, { calm: true });
  await Promise.all([
    ...[chapters.slice(0, 4), chapters.slice(4)].map((some) => visit(async (tab) => {
      expect("less motion was asked for", await tab.run(() => matchMedia("(prefers-reduced-motion: reduce)").matches), true);
      for (const id of some) {
        await chapter(tab, id);
        await sleep(300);
        // The numbers in it may change every few seconds, but nothing may travel.
        expect(`how much moves at #${id}`, await tab.run(async () => {
          const seen = new Set();
          for (let i = 0; i < 12; i++) { seen.add(document.querySelector("#model").toDataURL()); await new Promise((next) => setTimeout(next, 100)); }
          return seen.size <= 2;
        }), true);
      }
    })),
    visit(async (tab) => {
      await chapter(tab, "keep");
      await sleep(300);
      await tab.clickOn(".chips button", "Vault");
      expect("what's animated", await tab.run(() => document.getAnimations().filter((a) => a.playState === "running").length), 0);
    }),
    // A request goes from stop to stop without a dot that travels.
    visit(async (tab) => {
      await chapter(tab, "request");
      await tab.clickOn("#requests button", "Ask");
      const back = () => document.querySelector(".request .back[data-now]") !== null;
      expect("a request comes back", await tab.until(back).catch(() => tab.until(back)).catch(() => tab.until(back)), true);
    }),
  ]);
}
