"use client";

import { useLocale } from "@/app/components/LocaleProvider";
import HomeView from "./HomeView";

export default function HomeLocaleGate({
  children,
  aus = [],
}: {
  children: React.ReactNode;
  /** Per Admin ausgeschaltete SKUs, vom Server mitgegeben (der Client hat keine DB) */
  aus?: string[];
}) {
  const { locale } = useLocale();
  if (locale === "de") return <>{children}</>;
  return <HomeView locale={locale} aus={aus} />;
}
