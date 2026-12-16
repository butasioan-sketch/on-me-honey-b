import { cookies } from "next/headers";
import { cookieName, sessionId } from "@/lib/konto-token";
import { loadAccount } from "@/lib/konto-db";
import Konto from "./Konto";

export const metadata = { robots: { index: false, follow: false } };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ invalid?: string; token?: string }>;
}) {
  const sp = await searchParams;
  const token = /^[a-f0-9]{64}$/.test(sp.token ?? "") ? sp.token : undefined;
  const id = sessionId((await cookies()).get(cookieName)?.value);
  return (
    <Konto
      enabled={Boolean(process.env.KONTO_SECRET)}
      invalid={sp.invalid === "1"}
      token={token}
      account={id ? await loadAccount(id) : null}
    />
  );
}
