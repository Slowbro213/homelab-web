// Draws the pictures that aren't on the page itself: the icon for phones, and the
// preview that other sites show next to a link. They're committed, so this only has to
// run again when the look has changed.
//
//   node web/art/draw.mjs        needs what web/checks/run.mjs needs
import { readFile, writeFile } from "node:fs/promises";
import { openFirefox, sleep } from "../checks/firefox.mjs";
import { build, settle, start, stop } from "../checks/homelab.mjs";

const here = (name) => new URL(name, import.meta.url);

await build();
const browser = await openFirefox();
const snap = async (tab, name, format) => {
  const { data } = await tab.send("browsingContext.captureScreenshot", { origin: "viewport", format });
  await writeFile(here(name), Buffer.from(data, "base64"));
};
try {
  const icon = await browser.open(180, 180);
  const drawing = (await readFile(here("icon.svg"), "utf8")).replace("<svg ", '<svg style="position:fixed;inset:15px;width:150px" ');
  await icon.go(`data:text/html,${encodeURIComponent(`<body style="margin:0;background:#17211d">${drawing}`)}`);
  await snap(icon, "icon.png", { type: "image/png" });
  await icon.close();

  // The first instrument, a moment after a new version was released.
  const { address } = await start();
  const tab = await browser.open(1200, 630);
  await settle(tab, address);
  await tab.run(() => {
    document.documentElement.dataset.light = "off";
    for (const e of document.querySelectorAll(".strip, .lede, main > :not(.hero), footer, .skip")) e.remove();
    const hero = document.querySelector(".hero");
    hero.style.paddingBlock = "26px 0";
    hero.style.zoom = "0.87";
    hero.style.width = "1248px";
    document.querySelector(".hero h1").style.fontSize = "118px";
    document.querySelector(".recorder").style.gridRow = "2 / span 2";
  });
  await sleep(9000);
  await tab.run(() => { document.querySelector("#selector [value=new]").click(); document.querySelector("#press").click(); document.querySelector("#press").click(); });
  await sleep(15_500); // until it's ready again
  await snap(tab, "preview.jpg", { type: "image/jpeg", quality: 0.86 });
} finally {
  await browser.close();
  await stop();
}
