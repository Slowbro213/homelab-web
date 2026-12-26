// Sends each of the three requests, and follows them through the homelab.
import { chapter, settle } from "./homelab.mjs";
import { sleep } from "./firefox.mjs";

/** Run in the page: what's lit in the text, which stops a request has, and what came of it. */
const lit = () => [...document.querySelectorAll(".request li[data-now]")].filter((li) => li.checkVisibility()).map((li) => li.dataset.name).join();
const stops = () => [...document.querySelectorAll(".request li[data-at]")].filter((li) => li.checkVisibility()).map((li) => li.dataset.name);
const said = () => document.querySelector(".forks [data-chosen] .took").textContent.trim();

/** Notes every line that lights up, until the last one does. */
async function follow(tab, seconds) {
  const seen = [];
  for (const end = Date.now() + seconds * 1000; Date.now() < end && seen.at(-1) !== "You"; await sleep(200)) {
    const now = await tab.run(lit);
    if (now && now !== seen.at(-1)) seen.push(now);
  }
  return seen;
}

export default async function ({ visitor, start, expect, picture }) {
  const { address } = await start();
  const visit = (width, height, what) => visitor(width, height, async (tab) => {
    await settle(tab, address);
    // The drawing isn't in this chapter yet when the button is pressed. That's how it is for whoever is quick, too.
    await chapter(tab, "request");
    await what(tab);
  });
  await Promise.all([
    visit(390, 844, async (tab) => {
      await tab.clickOn("#requests button", "Ask");
      const way = follow(tab, 28), took = await tab.until(said), split = /Cloudflare/.test(took);
      // On a busy computer, the way to a made-up Cloudflare can take as long as all of it.
      expect("how long it took", took, split ? /^It's \d+ ms to my home and back\. \d+ ms of it goes to Cloudflare, whose building near you is called MXP, like the airport, and \d+ ms from there to one of the laptops\. That's the median of \d tries\.$/ : /^It's \d+ ms to my home and back\. That's the median of \d tries\.$/);
      expect("the ruler", await tab.run(() => [...document.querySelectorAll("#ruler span")].filter((s) => s.checkVisibility()).map((s) => /^\d+ ms$/.test(s.textContent))), split ? [true, true] : []);
      expect("the way of a question", await way, ["Cloudflare", "Tunnel", "Traefik", "Glass box", "You"]);
      expect("how slow the drawing is", await tab.until(() => document.querySelector("#forks .took span:last-child").textContent), /^The drawing took about [\d,]+ times as long\.$/);
      expect("the last line is on the screen", await tab.run(() => document.querySelector(".request li[data-now]").getBoundingClientRect().bottom <= innerHeight), true);
      await picture(tab, "ask");
    }),
    visit(1440, 900, async (tab) => {
      await tab.clickOn("#requests button", "Chess");
      const way = ["Cloudflare", "Tunnel", "Traefik", "A small proxy", "Sablier", "Chess Review", "PostgreSQL", "You"];
      expect("the stops to Chess Review", await tab.run(stops), way);
      expect("the way to an app that sleeps", await follow(tab, 45), way);
      expect("how long it took to wake", await tab.run(said), /^The answer was here after \d+\.\d s\.$/);
      await picture(tab, "chess");
      await tab.clickOn("#requests button", "Chess");
      expect("how long it takes when it's awake", await tab.until(said), /^The answer was here after \d+ ms\.$/);
    }),
    visit(852, 393, async (tab) => {
      await tab.clickOn("#requests button", "projects");
      expect("the way to my projects", await follow(tab, 34), ["Cloudflare", "Tunnel", "Traefik", "A small proxy", "Gitea", "PostgreSQL", "You"]);
      await picture(tab, "projects");
    }),
    visit(1440, 900, async (tab) => {
      // One can also take the stops one by one, and in any order.
      for (const name of ["Traefik", "Cloudflare", "Glass box", "You"]) {
        await tab.clickOn(`.request li[data-name="${name}"] button`);
        expect(`${name} by hand`, await tab.run(lit), name);
      }
      await tab.clickOn("#requests button", "Ask");
      expect("a real one after that", await tab.until(lit), "Cloudflare");
      await chapter(tab, "tailscale");
      expect("whoever goes on doesn't follow it any more", await tab.until(() => !document.querySelector(".request [data-now]")), true);
    }),
  ]);
}
