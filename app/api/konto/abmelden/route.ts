import { NextRequest, NextResponse } from "next/server";
import { cookieName, cookieOptions, sessionId } from "@/lib/konto-token";
import { deleteAccount } from "@/lib/konto-db";

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return new Response(null, { status: 403 });
  }
  const id = sessionId(request.cookies.get(cookieName)?.value);
  if (id && (await request.formData()).get("delete") === "yes")
    await deleteAccount(id);
  const response = NextResponse.redirect(new URL("/konto", request.url), 303);
  response.cookies.set(cookieName, "", { ...cookieOptions, maxAge: 0 });
  return response;
}
