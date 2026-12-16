// Handy-Rundgang (Jonny 16.12.2026): echtes Android-Handy per USB, Chrome per DevTools.
// Vorher: adb forward tcp:9222 localabstract:chrome_devtools_remote
// Aufruf: node scripts/handy-rundgang.js <ausgabeordner>
// Prüft, was in der CI (Software-Grafik) nicht geht: Dauerbewegung, Gyroskop-Wechsel auf echter
// GPU, Motiv mit dem Finger ziehen, Kopf/Layout auf Handybreite. Stellt localStorage danach wieder her.
const pw = require("playwright");
const sharp = require("sharp");
const BASE = process.env.BASE_URL || "https://on-me-honey-b.vercel.app",
  MOTIV = require("path").join(__dirname, "../tests/fixtures/motiv-test.png"),
  AUS = process.argv[2] || ".";
let fehler = 0;
const ok = (b, t) => {
  console.log(`handy ${b ? "OK  " : "FEHL"} ${t}`);
  if (!b) fehler++;
};
async function bild(loc) {
  const box = await loc.boundingBox();
  const buf = await loc
    .page()
    .screenshot({ timeout: 90000, animations: "allow", clip: box });
  const { data, info } = await sharp(buf)
    .resize(160)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, n: info.width * info.height };
}
const streuung = (a) => {
  let s = 0,
    q = 0;
  for (const v of a.data) {
    s += v;
    q += v * v;
  }
  const m = s / a.n;
  return Math.sqrt(q / a.n - m * m);
};
const diff = (a, b) => {
  let d = 0;
  for (let i = 0; i < a.n; i++) d += Math.abs(a.data[i] - b.data[i]);
  return d / a.n;
};
// Finger: echte Touch-Ereignisse über CDP
async function wischen(p, x, y, dx, dy, schritte = 10) {
  const cdp = await p.context().newCDPSession(p);
  const t = (type, px, py) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: px, y: py }],
    });
  await t("touchStart", x, y);
  for (let i = 1; i <= schritte; i++) {
    await t("touchMove", x + (dx * i) / schritte, y + (dy * i) / schritte);
    await p.waitForTimeout(40);
  }
  await t("touchEnd");
  await cdp.detach();
}
async function tippen(loc) {
  const b = await loc.boundingBox();
  const cdp = await loc.page().context().newCDPSession(loc.page());
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2;
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await cdp.detach();
}

(async () => {
  const b = await pw.chromium.connectOverCDP("http://127.0.0.1:9222");
  const ctx = b.contexts()[0];
  const offen = [];
  // Vorschau-Deployments: Zugangs-Token nur an die eigene Adresse, nie an Dritte
  const token = process.env.VERCEL_OIDC_TOKEN;
  const vorschau = token && !/on-me-honey-b\.vercel\.app/.test(BASE);
  const seite = async () => {
    const p = await ctx.newPage();
    offen.push(p);
    if (vorschau)
      await p.route(BASE + "/**", (r) =>
        r.continue({
          headers: {
            ...r.request().headers(),
            "x-vercel-trusted-oidc-idp-token": token,
          },
        }),
      );
    // Hintergrund-Tabs drosselt Chrome (keine Animation) → Tab nach vorn holen
    await p.bringToFront();
    return p;
  };
  const fehlerLog = (p, name) => {
    const e = [];
    p.on("pageerror", (x) => e.push(x.message));
    p.on("console", (m) => {
      if (
        m.type() === "error" &&
        !/favicon|vercel\/insights|Failed to load resource/.test(m.text())
      )
        e.push(m.text());
    });
    return () =>
      ok(
        e.length === 0,
        `${name}: keine JS-Fehler${e.length ? " → " + e.slice(0, 2).join(" | ").slice(0, 200) : ""}`,
      );
  };

  let p = await seite();
  await p.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  const SCHLUESSEL = ["on_me_honey_b_locale", "onme-leistung"];
  const vorher = await p.evaluate(
    (k) => Object.fromEntries(k.map((x) => [x, localStorage.getItem(x)])),
    SCHLUESSEL,
  );
  await p.evaluate(() => {
    localStorage.setItem("on_me_honey_b_locale", "de");
    localStorage.removeItem("onme-leistung");
  });
  try {
    // ── Startseite
    let pruef = fehlerLog(p, "Startseite");
    await p.reload({ waitUntil: "domcontentloaded" });
    const info = await p.evaluate(() => {
      const g = document.createElement("canvas").getContext("webgl");
      const e = g && g.getExtension("WEBGL_debug_renderer_info");
      return {
        breite: innerWidth,
        hoehe: innerHeight,
        dpr: devicePixelRatio,
        gpu: g
          ? String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER))
          : "kein WebGL",
      };
    });
    console.log(`handy INFO ${JSON.stringify(info)}`);
    const gal = p.getByTestId("produkt-galaxie");
    const cv = gal.locator("canvas").first();
    await cv.waitFor({ timeout: 60000 });
    await p.waitForTimeout(8000);
    const leistung = await p.evaluate(
      () => document.documentElement.dataset.leistung,
    );
    ok(["voll", "spar"].includes(leistung), `Leistungsmodus: ${leistung}`);
    const fps = await p.evaluate(
      () =>
        new Promise((r) => {
          let n = 0;
          const t0 = performance.now();
          const f = () => {
            n++;
            if (performance.now() - t0 < 3000) requestAnimationFrame(f);
            else r(Math.round((n * 1000) / (performance.now() - t0)));
          };
          requestAnimationFrame(f);
        }),
    );
    ok(fps >= 20, `Bildrate Startseite ${fps} fps`);
    const kopf = await p.evaluate(() => {
      const nav = document.querySelector("header .site-header-nav");
      return {
        sichtbar: nav && getComputedStyle(nav).display !== "none",
        links: nav
          ? [...nav.querySelectorAll("a")].map((a) => a.getAttribute("href"))
          : [],
        burger: document.querySelectorAll(".mobile-menu-button").length,
        ueberlauf: document.documentElement.scrollWidth > innerWidth,
      };
    });
    ok(
      kopf.sichtbar && kopf.links.join() === "/cart" && kopf.burger === 0,
      `Kopf: nur Sprache + Warenkorb (${JSON.stringify(kopf.links)})`,
    );
    ok(!kopf.ueberlauf, "kein seitliches Scrollen");
    const a1 = await bild(cv);
    await p.waitForTimeout(2000);
    const a2 = await bild(cv);
    ok(streuung(a1) > 8, `3D zeichnet (Streuung ${streuung(a1).toFixed(1)})`);
    ok(
      diff(a1, a2) > 0.3,
      `Dauerbewegung läuft (Differenz ${diff(a1, a2).toFixed(2)})`,
    );
    await p.screenshot({ path: `${AUS}/handy-start.png` });
    const status = () =>
      p
        .locator('[data-testid="produkt-galaxie"] [role="status"]')
        .first()
        .innerText();
    const s0 = await status();
    await tippen(p.getByRole("button", { name: "Nächstes Produkt" }).first());
    await p.waitForTimeout(1500);
    const s1 = await status();
    ok(s1 !== s0, `Tippen „Nächstes Produkt“ → „${s1.slice(0, 50)}“`);
    // Wischen auf der Walze/Szene: senkrecht = Kategorie (Gyroskop)
    const box = await cv.boundingBox();
    const g0 = await bild(cv);
    await wischen(
      p,
      box.x + box.width / 2,
      box.y + box.height * 0.6,
      0,
      -box.height * 0.3,
    );
    await p.waitForTimeout(300);
    const g1 = await bild(cv);
    await p.waitForTimeout(2500);
    const s2 = await status();
    console.log(`handy INFO nach Wischen hoch: „${s2.slice(0, 60)}“`);
    ok(
      diff(g0, g1) > 1,
      `Gyroskop-Wechsel sichtbar (Differenz ${diff(g0, g1).toFixed(2)})`,
    );
    const katVor = s2.split(",")[0];
    await gal.focus();
    await p.keyboard.press("ArrowDown");
    await p.waitForTimeout(2500);
    ok(
      (await status()).split(",")[0] !== katVor,
      `Kategoriewechsel → „${(await status()).split(",")[0]}“`,
    );
    await p.screenshot({ path: `${AUS}/handy-gyro.png` });
    await tippen(p.getByRole("button", { name: "Bewegung anhalten" }).first());
    await p.waitForTimeout(2500);
    const h1 = await bild(cv);
    await p.waitForTimeout(2000);
    const h2 = await bild(cv);
    ok(
      diff(h1, h2) < diff(a1, a2),
      `angehalten ruhiger (${diff(h1, h2).toFixed(2)} statt ${diff(a1, a2).toFixed(2)})`,
    );
    await tippen(
      p.getByRole("button", { name: "Bewegung fortsetzen" }).first(),
    );
    pruef();

    // ── Produktseiten: Motiv laden und mit dem Finger ziehen
    for (const sku of (process.env.SKUS || "1,027,098").split(",")) {
      p = await seite();
      pruef = fehlerLog(p, `/product/${sku}`);
      await p.goto(`${BASE}/product/${sku}`, {
        waitUntil: "domcontentloaded",
        timeout: 90000,
      });
      const viewer = p.getByTestId("glb-viewer");
      const vc = viewer.locator("canvas");
      await vc.waitFor({ timeout: 60000 });
      await vc.scrollIntoViewIfNeeded();
      await p.waitForTimeout(6000);
      const m0 = await bild(vc);
      ok(streuung(m0) > 6, `${sku}: Modell zeichnet`);
      await p.locator('input[type="file"]').first().setInputFiles(MOTIV);
      await viewer
        .locator('xpath=self::*[@data-print-ready="1"]')
        .waitFor({ timeout: 120000 });
      await vc.scrollIntoViewIfNeeded();
      await p.waitForTimeout(1500);
      const m1 = await bild(vc);
      ok(
        diff(m0, m1) > 1,
        `${sku}: Motiv sichtbar (Differenz ${diff(m0, m1).toFixed(2)})`,
      );
      const vb = await vc.boundingBox();
      let gezogen = false;
      for (const oy of [0, -0.08, 0.08, -0.15, 0.15]) {
        const x0 = await p.locator("#glb-x").inputValue();
        const scroll0 = await p.evaluate(() => scrollY);
        await wischen(
          p,
          vb.x + vb.width / 2,
          vb.y + vb.height * (0.5 + oy),
          vb.width * 0.15,
          vb.height * 0.08,
        );
        await p.waitForTimeout(700);
        const scroll1 = await p.evaluate(() => scrollY);
        if ((await p.locator("#glb-x").inputValue()) !== x0) {
          gezogen = true;
          ok(scroll1 === scroll0, `${sku}: Ziehen scrollt die Seite nicht`);
          break;
        }
      }
      ok(
        gezogen,
        `${sku}: Motiv mit Finger gezogen (x=${await p.locator("#glb-x").inputValue()}, y=${await p.locator("#glb-y").inputValue()})`,
      );
      const r0 = await bild(vc);
      await tippen(p.getByRole("button", { name: "360° drehen" }));
      await p.waitForTimeout(1500);
      const r1 = await bild(vc);
      ok(
        diff(r0, r1) > 0.5,
        `${sku}: 360° dreht (Differenz ${diff(r0, r1).toFixed(2)})`,
      );
      await p.screenshot({ path: `${AUS}/handy-${sku}.png` });
      pruef();
      await p.close();
    }

    // ── Kategorieseiten und Footer
    p = await seite();
    for (const u of ["/categories", "/categories/bekleidung", "/cart"]) {
      pruef = fehlerLog(p, u);
      const r = await p.goto(BASE + u, {
        waitUntil: "domcontentloaded",
        timeout: 90000,
      });
      await p.waitForTimeout(4000);
      ok(r && r.status() === 200, `${u}: HTTP ${r && r.status()}`);
      ok(
        !(await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )),
        `${u}: kein seitliches Scrollen`,
      );
      if (u.startsWith("/categories"))
        ok(
          (await p.locator(".galaxie-cryptex").count()) > 0,
          `${u}: Cryptex da`,
        );
      await p.screenshot({ path: `${AUS}/handy${u.replace(/\//g, "-")}.png` });
      pruef();
      p.removeAllListeners("pageerror");
      p.removeAllListeners("console");
    }
    ok(
      (await p.locator('footer a[href="/categories"]').count()) === 1,
      "Footer: „Alle Produkte“",
    );
  } finally {
    const q = offen.find((x) => !x.isClosed());
    if (q)
      await q
        .evaluate((v) => {
          for (const [k, w] of Object.entries(v))
            w === null
              ? localStorage.removeItem(k)
              : localStorage.setItem(k, w);
        }, vorher)
        .catch(() => {});
    for (const x of offen) if (!x.isClosed()) await x.close().catch(() => {});
  }
  console.log(`handy FERTIG – Fehler: ${fehler}`);
  process.exitCode = fehler ? 1 : 0;
  // Verbindung lösen, Chrome auf dem Handy bleibt offen
  process.exit();
})().catch((e) => {
  console.error("handy ABBRUCH", e.message.slice(0, 300));
  process.exit(1);
});
