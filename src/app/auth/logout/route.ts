import { NextResponse } from "next/server";
import { signOut } from "@/lib/auth";
import { getEnv } from "@/lib/cf";

export async function POST() {
  await signOut();
  return NextResponse.redirect(`${getEnv().APP_URL}/`, 303);
}
