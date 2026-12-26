// The page without JavaScript: all there is to read is there, and nothing that can't work.
export default async function ({ open, start, expect, picture }) {
  const [browser, { address }] = await Promise.all([open({ plain: true }), start()]);
  await Promise.all([[1440, 900], [390, 844]].map(async ([width, height]) => {
    const tab = await browser.open(width, height);
    await tab.go(address);
    // Firefox doesn't answer questions about a page once its scripts are off.
    if (!process.env.CHROMIUM) return picture(tab, `${width}`, "document");
    expect(`${width}: no script ran`, await tab.run(() => document.documentElement.classList.contains("on")), false);
    const said = await tab.run(() => ["#link-text", "#what", "#took"].map((s) => document.querySelector(s).textContent));
    for (const text of said) expect(`${width}: says what's missing`, text, /JavaScript/);
    expect(`${width}: what can be pressed, and does nothing`, await tab.run(() => [...document.querySelectorAll("button, input[type=range]")].filter((e) => e.checkVisibility() && e.id !== "press").map((e) => e.id || e.textContent.trim())), []);
    expect(`${width}: plates on the map`, await tab.run(() => [...document.querySelectorAll(".about-part")].filter((e) => e.checkVisibility()).length === document.querySelectorAll("#wall .part").length), true);
    expect(`${width}: empty numbers`, await tab.run(() => [...document.querySelectorAll(".drums, .meter")].filter((e) => e.checkVisibility()).length), 0);
    expect(`${width}: sideways scrolling`, await tab.run(() => document.documentElement.scrollWidth <= innerWidth), true);
    await picture(tab, `${width}`, "document");
  }));
}
