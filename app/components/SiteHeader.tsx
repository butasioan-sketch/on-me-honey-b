"use client";

import Link from "next/link";
import Image from "next/image";
import LocaleSwitcher from "./LocaleSwitcher";
import CartCount from "@/app/components/CartCount";

export default function SiteHeader() {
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

      <nav
        className="site-header-nav"
        style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}
      >
        {/* Nur Sprache und Warenkorb (Jonny 16.12.2026): Produkte erreicht man über die Startseite/Logo und den Footer */}
        <LocaleSwitcher />

        {/* Prominenter Warenkorb */}
        <CartCount />
      </nav>
    </header>
  );
}
