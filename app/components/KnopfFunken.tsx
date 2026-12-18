"use client";
import { useEffect } from "react";

/**
 * Knopf-Gefühl (Jonny 18.12.2026): Beim Antippen stäuben Pollen-Waben aus der Fingerstelle,
 * Kaufknöpfe geben einen kurzen Haptik-Tick. Beim Hinzufügen fliegt eine goldene Wabe
 * zum Warenkorb (Ereignis „wabe-flug“ mit der Herkunft als DOMRect).
 * Alles außerhalb des Knopfs im Dokument (clip-path der Waben schneidet sonst ab),
 * nur transform/opacity, aus bei „Bewegung reduzieren“ und im Sparmodus.
 */
const KNOPF =
  "button:not(:disabled), .galaxie-knopf, a.plt-btn-primary, a.plt-btn-secondary";

function ruhig() {
  return (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.documentElement.dataset.leistung === "spar"
  );
}

function funken(x: number, y: number, gold: boolean) {
  const box = document.createElement("span");
  box.className = "knopf-funken";
  box.style.left = `${x}px`;
  box.style.top = `${y}px`;
  const n = gold ? 9 : 6;
  for (let i = 0; i < n; i++) {
    const s = document.createElement("i");
    const w = (i / n) * Math.PI * 2 + Math.random() * 0.5;
    const r = (gold ? 34 : 24) + Math.random() * 18;
    s.style.setProperty("--dx", `${Math.cos(w) * r}px`);
    s.style.setProperty("--dy", `${Math.sin(w) * r - 8}px`);
    s.style.animationDelay = `${Math.random() * 60}ms`;
    box.appendChild(s);
  }
  document.body.appendChild(box);
  window.setTimeout(() => box.remove(), 800);
}

function ziel(): HTMLElement | null {
  const alle = [
    ...document.querySelectorAll<HTMLElement>("[data-warenkorb-ziel]"),
  ];
  return (
    alle.find((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
    }) ?? null
  );
}

function flug(von: DOMRect) {
  const z = ziel();
  if (!z) return;
  const an = z.getBoundingClientRect();
  const x0 = von.left + von.width / 2,
    y0 = von.top + von.height / 2;
  const x1 = an.left + an.width / 2,
    y1 = an.top + an.height / 2;
  const w = document.createElement("span");
  w.className = "wabe-flug";
  w.style.left = `${x0}px`;
  w.style.top = `${y0}px`;
  document.body.appendChild(w);
  const dx = x1 - x0,
    dy = y1 - y0;
  const bogen = Math.min(-60, dy * 0.4 - 80);
  const a = w.animate(
    [
      { transform: "translate(-50%,-50%) scale(0.4) rotate(0deg)", opacity: 0 },
      {
        transform: `translate(calc(-50% + ${dx * 0.45}px), calc(-50% + ${dy * 0.45 + bogen}px)) scale(1.15) rotate(120deg)`,
        opacity: 1,
        offset: 0.45,
      },
      {
        transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.35) rotate(240deg)`,
        opacity: 0.9,
      },
    ],
    { duration: 780, easing: "cubic-bezier(0.45, 0, 0.2, 1)" },
  );
  a.onfinish = () => {
    w.remove();
    z.animate(
      [
        { transform: "scale(1)", filter: "brightness(1)" },
        { transform: "scale(1.18)", filter: "brightness(1.5)" },
        { transform: "scale(1)", filter: "brightness(1)" },
      ],
      { duration: 420, easing: "cubic-bezier(0.3, 1.6, 0.5, 1)" },
    );
    funken(x1, y1, true);
  };
}

export default function KnopfFunken() {
  useEffect(() => {
    const druck = (e: PointerEvent) => {
      const k = (e.target as Element | null)?.closest?.(KNOPF);
      if (!k || ruhig()) return;
      const gold = k.matches(".plt-btn-primary, .galaxie-knopf");
      funken(e.clientX, e.clientY, gold);
      if (gold && e.pointerType === "touch") navigator.vibrate?.(8);
    };
    const wabe = (e: Event) => {
      if (ruhig()) return;
      const r = (e as CustomEvent<DOMRect>).detail;
      if (r) flug(r);
    };
    document.addEventListener("pointerdown", druck, { passive: true });
    window.addEventListener("wabe-flug", wabe);
    return () => {
      document.removeEventListener("pointerdown", druck);
      window.removeEventListener("wabe-flug", wabe);
    };
  }, []);
  return null;
}
