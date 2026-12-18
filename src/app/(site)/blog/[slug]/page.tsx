import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/cf";
import { posts } from "@/db/schema";
import { formatDate } from "@/lib/format";

async function getPost(slug: string) {
  return getDb().query.posts.findFirst({ where: and(eq(posts.slug, slug), eq(posts.published, true)) });
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">) {
  const post = await getPost((await params).slug);
  return post ? { title: post.title, description: post.excerpt } : {};
}

export default async function PostPage({ params }: PageProps<"/blog/[slug]">) {
  const post = await getPost((await params).slug);
  if (!post) notFound();
  return (
    <article className="container-x max-w-3xl py-14 sm:py-20">
      <p className="text-sm text-slate-500">{formatDate(post.publishedAt)}</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{post.title}</h1>
      <div className="prose-lite mt-8">
        {post.body.split(/\n{2,}/).map((para, i) =>
          para.startsWith("## ") ? <h2 key={i}>{para.slice(3)}</h2> : <p key={i}>{para}</p>,
        )}
      </div>
    </article>
  );
}
