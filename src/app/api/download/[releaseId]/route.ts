import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, getEnv } from "@/lib/cf";
import { downloads, licenses, releases } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { coversRelease } from "@/lib/licenses";
import { rateLimit } from "@/lib/rate-limit";

/** Streams a release ZIP from the private R2 bucket to a customer whose license covers it. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/download/[releaseId]">) {
  const env = getEnv();
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${env.APP_URL}/login?next=/account`, 303);
  if (!(await rateLimit(`dl:${user.id}`, 30, 3600))) {
    return new NextResponse("Too many downloads. Try again later.", { status: 429 });
  }

  const db = getDb();
  const { releaseId } = await ctx.params;
  const release = await db.query.releases.findFirst({ where: eq(releases.id, releaseId) });
  if (!release || (!release.published && user.role !== "admin")) {
    return new NextResponse("Not found", { status: 404 });
  }

  const userLicenses = await db.query.licenses.findMany({ where: eq(licenses.userId, user.id) });
  const license = userLicenses.find((l) => coversRelease(l, release));
  if (!license && user.role !== "admin") {
    return new NextResponse("Your license does not include this version.", { status: 403 });
  }

  const object = await env.FILES.get(release.r2Key);
  if (!object) return new NextResponse("File missing", { status: 404 });

  if (license) {
    await db.insert(downloads).values({
      userId: user.id,
      releaseId: release.id,
      licenseId: license.id,
      ip: req.headers.get("cf-connecting-ip"),
    });
  }
  return new NextResponse(object.body, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(object.size),
      "Content-Disposition": `attachment; filename="${release.fileName.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
