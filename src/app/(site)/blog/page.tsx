import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedPosts } from "@/lib/queries";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Blog" };

export default async function BlogPage() {
  const posts = await getPublishedPosts();
  return (
    <div className="container-x max-w-4xl py-14 sm:py-20">
      <h1 className="text-4xl font-extrabold tracking-tight">Blog</h1>
      <p className="mt-3 text-slate-600">Guides, tips and product news.</p>
      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        {posts.length === 0 && <p className="text-slate-500">No posts yet. Check back soon.</p>}
        {posts.map((p) => (
          <Link key={p.id} href={`/blog/${p.slug}`} className="card transition hover:shadow-md">
            <p className="text-xs text-slate-500">{formatDate(p.publishedAt)}</p>
            <h2 className="mt-2 text-lg font-bold">{p.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{p.excerpt}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
