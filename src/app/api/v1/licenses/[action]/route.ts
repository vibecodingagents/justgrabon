import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { activateLicense, deactivateLicense, licensePayload, validateLicense } from "@/lib/licenses";
import { rateLimit } from "@/lib/rate-limit";

/**
 * Public license API called by installed copies of the CMS.
 * POST /api/v1/licenses/{activate|validate|deactivate}  { "key": "...", "domain": "example.com" }
 */
const body = z.object({ key: z.string().min(10).max(64), domain: z.string().min(1).max(253) });
const handlers = { activate: activateLicense, validate: validateLicense, deactivate: deactivateLicense };

export async function POST(req: NextRequest, ctx: RouteContext<"/api/v1/licenses/[action]">) {
  const { action } = await ctx.params;
  const handler = handlers[action as keyof typeof handlers];
  if (!handler) return NextResponse.json({ valid: false, error: "unknown_action" }, { status: 404 });

  const ip = req.headers.get("cf-connecting-ip") ?? "unknown";
  if (!(await rateLimit(`lic:${ip}`, 60, 60))) {
    return NextResponse.json({ valid: false, error: "rate_limited" }, { status: 429 });
  }
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ valid: false, error: "invalid_request" }, { status: 400 });

  const result = await handler(parsed.data.key, parsed.data.domain);
  if (!result.ok) return NextResponse.json({ valid: false, error: result.error }, { status: result.status });
  return NextResponse.json(licensePayload(result));
}
