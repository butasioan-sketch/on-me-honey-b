// Browser-Rundgang (Jonny 15.12.2026): 3D, Animationen, Motiv ziehen, Seiten – gegen Live.
// Aufruf: node scripts/browser-rundgang.js <chromium|firefox> <ausgabeordner>
// Läuft in .github/workflows/browser-rundgang.yml (Laptop zu langsam für Software-3D).
const pw = require("playwright");
const sharp = require("sharp");
const BASE = process.env.BASE_URL || "https://on-me-honey-b.vercel.app",
  MOTIV = require("path").join(__dirname, "../tests/fixtures/motiv-test.png");
const engine = process.argv[2] || "chromium";
let fehler = 0;
const ok = (b, t) => {
  console.log(`${engine} ${b ? "OK  " : "FEHL"} ${t}`);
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
// Software-Grafik (CI, Headless): Die Seite hält die Dauerbewegung absichtlich an (GalaxieSzene
// „schwach“); dann sind nur Wechsel-Animationen prüfbar, die Dauerbewegung erst auf echter Hardware.
const softwareGrafik = (p) =>
  p.evaluate(() => {
    try {
      const g = document.createElement("canvas").getContext("webgl");
      const e = g.getExtension("WEBGL_debug_renderer_info");
      return /swiftshader|llvmpipe|software|softpipe/i.test(
        String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)),
      );
    } catch {
      return true;
    }
  });
const diff = (a, b) => {
  let d = 0;
  for (let i = 0; i < a.n; i++) d += Math.abs(a.data[i] - b.data[i]);
  return d / a.n;
};
(async () => {
  const b = await pw[engine].launch(
    engine === "firefox"
      ? // Headless-Firefox auf Linux hat kein WebGL → sichtbar auf virtuellem Bildschirm (xvfb-run)
        {
          headless: !process.env.SICHTBAR,
          firefoxUserPrefs: { "webgl.force-enabled": true },
        }
      : {},
  );
  const neu = async (opt = {}) => {
    const c = await b.newContext({
      viewport: { width: 1280, height: 860 },
      locale: "de-DE",
      ...opt,
    });
    await c.addInitScript(() => {
      try {
        localStorage.setItem("on_me_honey_b_cookie_consent", "declined");
      } catch {}
    });
    return c;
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
  const cookieWeg = (p) =>
    p
      .getByRole("button", { name: "Ablehnen" })
      .click({ timeout: 5000 })
      .catch(() => {});

  if (!process.env.NUR_PRODUKT) {
    // ── Startseite: 3D läuft, Bedienung, Gyroskop-Wechsel, Anhalten
    let c = await neu();
    let p = await c.newPage();
    const pruef = fehlerLog(p, "Startseite");
    await p.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
    await cookieWeg(p);
    const gal = p.getByTestId("produkt-galaxie");
    await gal.waitFor({ timeout: 60000 });
    const cv = gal.locator("canvas").first();
    await cv.waitFor({ timeout: 60000 });
    await p.waitForTimeout(9000);
    ok(
      ["voll", "spar"].includes(
        await p.evaluate(() => document.documentElement.dataset.leistung),
      ),
      `Leistungsmodus gesetzt: ${await p.evaluate(() => document.documentElement.dataset.leistung)}`,
    );
    const a1 = await bild(cv);
    await p.waitForTimeout(2500);
    const a2 = await bild(cv);
    ok(
      streuung(a1) > 8,
      `3D-Szene zeichnet (Streuung ${streuung(a1).toFixed(1)})`,
    );
    const sw = await softwareGrafik(p);
    if (sw)
      console.log(
        `${engine} INFO Software-Grafik: Dauerbewegung ruht absichtlich, nur Wechsel-Animationen prüfbar`,
      );
    else
      ok(
        diff(a1, a2) > 0.3,
        `Animation läuft (Bilddifferenz ${diff(a1, a2).toFixed(2)})`,
      );
    const status = () =>
      p
        .locator('[data-testid="produkt-galaxie"] [role="status"]')
        .first()
        .innerText();
    const s0 = await status();
    await gal.focus();
    await p.keyboard.press("ArrowRight");
    await p.waitForTimeout(1500);
    const s1 = await status();
    ok(
      s1 !== s0 && s1.length > 0,
      `Pfeil rechts → nächstes Produkt („${s1.slice(0, 60)}“)`,
    );
    const g0 = await bild(cv);
    await p.keyboard.press("ArrowDown");
    await p.waitForTimeout(350);
    const g1 = await bild(cv);
    await p.waitForTimeout(2500);
    const g2 = await bild(cv);
    const s2 = await status();
    ok(
      s2.split(",")[0] !== s1.split(",")[0],
      `Pfeil runter → neue Kategorie („${s2.split(",")[0]}“)`,
    );
    ok(
      diff(g0, g1) > 1,
      `Gyroskop-Wechsel sichtbar (Differenz ${diff(g0, g1).toFixed(2)})`,
    );
    await p.getByRole("button", { name: "Nächstes Produkt" }).first().click();
    await p.waitForTimeout(1500);
    ok((await status()) !== s2, "Knopf „Nächstes Produkt“ wechselt");
    await p.getByRole("button", { name: "Bewegung anhalten" }).first().click();
    await p.waitForTimeout(2500);
    const h1 = await bild(cv);
    await p.waitForTimeout(2000);
    const h2 = await bild(cv);
    ok(
      await p
        .getByRole("button", { name: "Bewegung fortsetzen" })
        .first()
        .isVisible(),
      "Knopf wechselt auf „Bewegung fortsetzen“",
    );
    if (!sw)
      ok(
        diff(h1, h2) < diff(a1, a2),
        `angehalten ruhiger (Differenz ${diff(h1, h2).toFixed(2)} statt ${diff(a1, a2).toFixed(2)})`,
      );
    await p.screenshot({ path: `${process.argv[3]}/test-${engine}-start.png` });
    pruef();
    await c.close();

    // ── Bewegung reduzieren + Sparmodus
    c = await neu({ reducedMotion: "reduce" });
    p = await c.newPage();
    await p.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
    await cookieWeg(p);
    let cv2 = p.getByTestId("produkt-galaxie").locator("canvas").first();
    await cv2.waitFor({ timeout: 60000 });
    await p.waitForTimeout(8000);
    const r1 = await bild(cv2);
    await p.waitForTimeout(2500);
    const r2 = await bild(cv2);
    ok(
      diff(r1, r2) < 0.3,
      `„Bewegung reduzieren“: steht still (Differenz ${diff(r1, r2).toFixed(2)})`,
    );
    await c.close();
    c = await neu();
    await c.addInitScript(() => localStorage.setItem("onme-leistung", "spar"));
    p = await c.newPage();
    await p.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
    cv2 = p.getByTestId("produkt-galaxie").locator("canvas").first();
    await cv2.waitFor({ timeout: 60000 });
    await p.waitForTimeout(8000);
    ok(
      (await p.evaluate(() => document.documentElement.dataset.leistung)) ===
        "spar",
      "Sparmodus manuell aktiv",
    );
    const sp1 = await bild(cv2);
    await p.waitForTimeout(2500);
    const sp2 = await bild(cv2);
    ok(
      streuung(sp1) > 8 && (sw || diff(sp1, sp2) > 0.3),
      `Sparmodus: zeichnet${sw ? "" : " und bewegt sich"} (Differenz ${diff(sp1, sp2).toFixed(2)})`,
    );
    ok(
      (await p.evaluate(
        () =>
          getComputedStyle(
            document.querySelector(".plt-header") || document.body,
          ).backdropFilter,
      )) === "none",
      "Sparmodus: keine Glas-Unschärfe",
    );
    await c.close();
    // Sprachen: Walze folgt der gewählten Sprache (RO/EN, 15.12.2026)
    for (const [l, erwartet] of [
      ["en", "Next product"],
      ["ro", "Produsul următor"],
    ]) {
      c = await neu();
      await c.addInitScript((x) => {
        localStorage.setItem("on_me_honey_b_locale", x);
        localStorage.setItem("onme-leistung", "spar");
      }, l);
      p = await c.newPage();
      await p.goto(BASE + "/", {
        waitUntil: "domcontentloaded",
        timeout: 90000,
      });
      const knopf = p.getByRole("button", { name: erwartet }).first();
      const da = await knopf.waitFor({ timeout: 60000 }).then(
        () => true,
        () => false,
      );
      const deutsch = await p
        .getByRole("button", { name: "Nächstes Produkt" })
        .count();
      ok(
        da && deutsch === 0,
        `Sprache ${l}: Walze zeigt „${erwartet}“, kein Deutsch`,
      );
      await c.close();
    }
  }
  // ── Produktseiten: 3D, Motiv landet, Ziehen, Zentrieren, Rückseite, 360°
  for (const sku of (process.env.SKUS || "1,027,098,051").split(",")) {
    c = await neu({ reducedMotion: "no-preference" });
    p = await c.newPage();
    pruef = fehlerLog(p, `/product/${sku}`);
    await p.goto(`${BASE}/product/${sku}`, {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    await cookieWeg(p);
    const viewer = p.getByTestId("glb-viewer");
    const vc = viewer.locator("canvas");
    await vc.waitFor({ timeout: 60000 });
    await p.waitForTimeout(7000);
    const m0 = await bild(vc);
    ok(
      streuung(m0) > 6,
      `${sku}: Modell zeichnet (Streuung ${streuung(m0).toFixed(1)})`,
    );
    await p.locator('input[type="file"]').first().setInputFiles(MOTIV);
    await viewer
      .locator('xpath=self::*[@data-print-ready="1"]')
      .waitFor({ timeout: 120000 });
    await p.waitForTimeout(1800);
    const m1 = await bild(vc);
    ok(
      diff(m0, m1) > 1,
      `${sku}: Motiv sichtbar auf dem Modell (Differenz ${diff(m0, m1).toFixed(2)})`,
    );
    const box = await vc.boundingBox();
    let gezogen = false;
    for (const oy of [0, -0.08, 0.08, -0.15, 0.15]) {
      const x0 = await p.locator("#glb-x").inputValue();
      const sx = box.x + box.width / 2,
        sy = box.y + box.height * (0.5 + oy);
      await p.mouse.move(sx, sy);
      await p.mouse.down();
      for (let i = 1; i <= 8; i++) {
        await p.mouse.move(sx + i * 7, sy + i * 4);
        await p.waitForTimeout(80);
      }
      await p.mouse.up();
      await p.waitForTimeout(700);
      if ((await p.locator("#glb-x").inputValue()) !== x0) {
        gezogen = true;
        break;
      }
    }
    ok(
      gezogen,
      `${sku}: Motiv mit Maus gezogen (x=${await p.locator("#glb-x").inputValue()}, y=${await p.locator("#glb-y").inputValue()})`,
    );
    await p
      .getByRole("button", { name: "Zentrieren" })
      .evaluate((el) => el.click());
    await p.waitForTimeout(500);
    ok(
      (await p.locator("#glb-x").inputValue()) === "0" &&
        (await p.locator("#glb-y").inputValue()) === "0",
      `${sku}: Zentrieren setzt auf Mitte`,
    );
    const v0 = await bild(vc);
    await p
      .getByRole("button", { name: "Rückseite" })
      .evaluate((el) => el.click());
    await p.waitForTimeout(2500);
    const v1 = await bild(vc);
    ok(
      diff(v0, v1) > 1,
      `${sku}: Rückseite dreht das Modell (Differenz ${diff(v0, v1).toFixed(2)})`,
    );
    await p
      .getByRole("button", { name: "360° drehen" })
      .evaluate((el) => el.click());
    await p.waitForTimeout(1500);
    const d1 = await bild(vc);
    await p.waitForTimeout(2000);
    const d2 = await bild(vc);
    ok(
      diff(d1, d2) > 0.5,
      `${sku}: 360°-Drehung läuft (Differenz ${diff(d1, d2).toFixed(2)})`,
    );
    await p.screenshot({
      path: `${process.argv[3]}/test-${engine}-${sku}.png`,
    });
    pruef();
    await c.close();
  }

  // ── Weitere Seiten
  c = await neu();
  p = await c.newPage();
  for (const u of [
    "/cart",
    "/versand",
    "/tracking",
    "/categories",
    "/categories/bekleidung",
    "/so-gehts",
    "/faq",
    "/impressum",
  ]) {
    pruef = fehlerLog(p, u);
    const r = await p.goto(BASE + u, {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    await p.waitForTimeout(2500);
    ok(r && r.status() === 200, `${u}: HTTP ${r && r.status()}`);
    ok(await p.locator("footer").first().isVisible(), `${u}: Footer sichtbar`);
    if (u.startsWith("/categories"))
      ok(
        (await p.locator(".galaxie-cryptex").count()) > 0,
        `${u}: Cryptex statt Planetenbahnen`,
      );
    pruef();
    p.removeAllListeners("pageerror");
    p.removeAllListeners("console");
  }
  await b.close();
  console.log(`${engine} FERTIG – Fehler: ${fehler}`);
  process.exitCode = fehler ? 1 : 0;
})().catch((e) => {
  console.error(`${engine} ABBRUCH`, e.message.slice(0, 300));
  process.exit(1);
});
