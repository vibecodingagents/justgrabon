import { NextResponse, type NextRequest } from "next/server";
import { consumeLoginToken } from "@/lib/auth";
import { getEnv } from "@/lib/cf";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const base = getEnv().APP_URL;
  const next = token ? await consumeLoginToken(token) : null;
  return NextResponse.redirect(next ? `${base}${next}` : `${base}/login?error=expired`, 303);
}
