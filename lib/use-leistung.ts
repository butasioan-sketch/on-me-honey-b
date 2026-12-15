"use client";

import { useSyncExternalStore } from "react";
import { aktuelleLeistung, beobachteLeistung } from "@/lib/leistung";

/** true im Sparmodus; auf dem Server und beim Hydrieren „voll“. */
export function useSparmodus(): boolean {
  return useSyncExternalStore(
    (f) => beobachteLeistung(() => f()),
    () => aktuelleLeistung() === "spar",
    () => false,
  );
}
