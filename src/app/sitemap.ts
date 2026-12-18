import type { MetadataRoute } from "next";
import { getPublishedPosts } from "@/lib/queries";

export const dynamic = "force-dynamic";

const base = "https://justgrabon.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const statics = ["", "/pricing", "/demo", "/blog", "/changelog", "/contact", "/legal/terms", "/legal/privacy", "/legal/refund", "/legal/license"];
  const posts = await getPublishedPosts().catch(() => []);
  return [
    ...statics.map((p) => ({ url: `${base}${p}` })),
    ...posts.map((p) => ({ url: `${base}/blog/${p.slug}`, lastModified: p.publishedAt ?? undefined })),
  ];
}
