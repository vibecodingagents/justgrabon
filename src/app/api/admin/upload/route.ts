import { NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/lib/cf";
import { getCurrentUser } from "@/lib/auth";

const MAX_BYTES = 90 * 1024 * 1024; // Workers accept request bodies up to 100 MB

/** Admin-only: PUT a release ZIP into the private R2 bucket. */
export async function PUT(req: NextRequest) {
  const user = await getCurrentUser();
  if (user?.role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const name = (req.nextUrl.searchParams.get("name") ?? "release.zip").replace(/[^\w.\-]/g, "_");
  if (!name.toLowerCase().endsWith(".zip")) {
    return NextResponse.json({ error: "Only .zip files are allowed" }, { status: 400 });
  }
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) return NextResponse.json({ error: "File is larger than 90 MB" }, { status: 413 });

  const body = await req.arrayBuffer();
  if (!body.byteLength) return NextResponse.json({ error: "Empty file" }, { status: 400 });
  const key = `releases/${Date.now()}-${name}`;
  await getEnv().FILES.put(key, body, {
    httpMetadata: { contentType: "application/zip" },
    customMetadata: { uploadedBy: user.email },
  });
  return NextResponse.json({ key, size: body.byteLength, name });
}
