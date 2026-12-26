// The page without JavaScript: all there is to read is there, and nothing that can't work.
export default async function ({ open, start, expect, picture }) {
  const [browser, { address }] = await Promise.all([open({ plain: true }), start()]);
  await Promise.all([[1440, 900], [390, 844]].map(async ([width, height]) => {
    const tab = await browser.open(width, height), firefox = !process.env.CHROMIUM;
    await tab.go(address);
    await picture(tab, `${width}`, "document");
    // Firefox runs no functions in a page whose scripts are off, so it can't say what's visible.
    const said = firefox ? await tab.texts("noscript p") : await tab.run(() => [...document.querySelectorAll("noscript p")].filter((e) => e.checkVisibility()).map((e) => e.textContent));
    expect(`${width}: places that say what's missing`, said.filter((text) => /JavaScript/.test(text)).length, 4);
    if (firefox) return expect(`${width}: no script ran`, await tab.texts("#status span"), ["Looking for my homelab"]);
    expect(`${width}: what needs a script, and is there anyway`, await tab.run(() => [...document.querySelectorAll(".live")].filter((e) => e.checkVisibility()).map((e) => e.id || e.className)), []);
    expect(`${width}: what can be pressed`, await tab.run(() => [...document.querySelectorAll("main button")].filter((e) => e.checkVisibility() && !e.popoverTargetElement && !e.closest("#orders")).map((e) => e.textContent.trim())), []);
    expect(`${width}: numbers that nobody knows`, await tab.run(() => [...document.querySelectorAll("b")].filter((e) => e.checkVisibility() && e.textContent === "?").length), 0);
    expect(`${width}: the size of the still picture`, await tab.run(() => { const e = document.querySelector(".still"); return e.naturalWidth > 0 && ["width", "height"].map((side) => Number(e.getAttribute(side))).join() === [e.naturalWidth, e.naturalHeight].join(); }), true);
    expect(`${width}: sideways scrolling`, await tab.run(() => document.documentElement.scrollWidth <= innerWidth), true);
  }));
}
