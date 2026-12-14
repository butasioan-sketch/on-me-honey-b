"use client";

import Link from "next/link";
import Image from "next/image";
import { useLocale } from "./LocaleProvider";
import LocaleSwitcher from "./LocaleSwitcher";
import CartCount from "@/app/components/CartCount";
import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

/** Cryptex-Knopf (Jonny 14.12.2026): jeder Menüpunkt ist eine Scheibe der Walze. Beim
 *  Darüberfahren rollt die Beschriftung eine Stelle weiter wie ein Zahlenschloss. */
function CryptexKnopf({
  href,
  aktiv,
  children,
  ariaLabel,
}: {
  href: string;
  aktiv: boolean;
  children: ReactNode;
  ariaLabel?: string;
}) {
  return (
    <Link
      href={href}
      className="cx-knopf"
      data-aktiv={aktiv ? "1" : undefined}
      aria-current={aktiv ? "page" : undefined}
      aria-label={ariaLabel}
    >
      <span className="cx-fenster">
        <span className="cx-walze">
          <span className="cx-zeichen">{children}</span>
          <span className="cx-zeichen" aria-hidden="true">
            {children}
          </span>
        </span>
      </span>
    </Link>
  );
}

export default function SiteHeader() {
  const { t, locale } = useLocale();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pfad = usePathname() ?? "/";
  const ist = (h: string) => (h === "/" ? pfad === "/" : pfad.startsWith(h));

  return (
    <header className="plt-header site-header">
      <Link
        href="/"
        style={{
          display: "flex",
          alignItems: "center",
          textDecoration: "none",
        }}
      >
        <Image
          src="/logo.png"
          alt="ON ME HONEY B"
          width={40}
          height={40}
          className="site-emblem"
          style={{ borderRadius: "50%", marginRight: "0.6rem" }}
          priority
        />
        <div className="brand-text">
          <span
            style={{
              fontSize: "1.02rem",
              fontWeight: 800,
              letterSpacing: "0.05em",
              color: "#fff",
            }}
          >
            ON ME HONEY B
          </span>
          <span
            style={{
              fontSize: "0.58rem",
              fontWeight: 500,
              letterSpacing: "0.08em",
              color: "#888",
              textTransform: "uppercase",
            }}
          >
            Personalisierte Textilien
          </span>
        </div>
      </Link>

      {/* Mobile Menu Button */}
      <button
        className="mobile-menu-button"
        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        aria-label="Menü"
        style={{ display: "none" }}
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          {mobileMenuOpen ? (
            <path d="M18 6L6 18M6 6l12 12" />
          ) : (
            <>
              <path d="M3 12h18M3 6h18M3 18h18" />
            </>
          )}
        </svg>
      </button>

      <nav
        className="site-header-nav"
        style={{ display: "flex", gap: "1.5rem", alignItems: "center" }}
      >
        {/* Cryptex-Walze: Kappen links/rechts, dazwischen die Scheiben */}
        <div className="cx-leiste" role="list">
          <CryptexKnopf
            href="/"
            aktiv={ist("/")}
            ariaLabel="Home – zur Startseite"
          >
            Home
          </CryptexKnopf>
          <CryptexKnopf href="/categories" aktiv={ist("/categories")}>
            {locale === "ro"
              ? "Produse"
              : locale === "en"
                ? "Products"
                : "Produkte"}
          </CryptexKnopf>
          <CryptexKnopf href="/product/1" aktiv={pfad === "/product/1"}>
            {t.nav.shirt}
          </CryptexKnopf>
          <CryptexKnopf href="/product/2" aktiv={pfad === "/product/2"}>
            {t.nav.shorts}
          </CryptexKnopf>
          <CryptexKnopf href="/geschenke" aktiv={ist("/geschenke")}>
            {t.nav.gifts}
          </CryptexKnopf>
          <CryptexKnopf href="/so-gehts" aktiv={ist("/so-gehts")}>
            {locale === "ro"
              ? "Cum funcționează"
              : locale === "en"
                ? "How it works"
                : "So geht's"}
          </CryptexKnopf>
        </div>
        <LocaleSwitcher />

        {/* Prominenter Warenkorb */}
        <CartCount />
      </nav>

      {/* Mobile Menu Overlay */}
      {mobileMenuOpen && (
        <div
          className="mobile-menu-overlay"
          onClick={() => setMobileMenuOpen(false)}
        >
          <nav className="mobile-menu" onClick={(e) => e.stopPropagation()}>
            <Link href="/" onClick={() => setMobileMenuOpen(false)}>
              Home
            </Link>
            <Link href="/categories" onClick={() => setMobileMenuOpen(false)}>
              Alle Produkte
            </Link>
            <Link href="/product/1" onClick={() => setMobileMenuOpen(false)}>
              {t.nav.shirt}
            </Link>
            <Link href="/product/2" onClick={() => setMobileMenuOpen(false)}>
              {t.nav.shorts}
            </Link>
            <Link href="/geschenke" onClick={() => setMobileMenuOpen(false)}>
              {t.nav.gifts}
            </Link>
            <Link href="/so-gehts" onClick={() => setMobileMenuOpen(false)}>
              {locale === "ro"
                ? "Cum funcționează (video)"
                : locale === "en"
                  ? "How it works (video)"
                  : "So geht's (Video)"}
            </Link>
            <Link href="/versand" onClick={() => setMobileMenuOpen(false)}>
              {t.nav.shipping}
            </Link>
            <Link href="/cart" onClick={() => setMobileMenuOpen(false)}>
              {t.nav.cart}
            </Link>
            <div style={{ marginTop: "1rem" }}>
              <LocaleSwitcher />
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
