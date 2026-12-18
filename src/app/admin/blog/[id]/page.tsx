import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/cf";
import { posts } from "@/db/schema";
import { PageHeader } from "@/components/admin-table";
import { deletePost, savePost } from "../../actions";

export default async function EditPostPage({ params }: PageProps<"/admin/blog/[id]">) {
  const { id } = await params;
  const post = id === "new" ? null : await getDb().query.posts.findFirst({ where: eq(posts.id, id) });
  if (id !== "new" && !post) notFound();
  return (
    <>
      <PageHeader title={post ? "Edit post" : "New post"} />
      <form action={savePost} className="card max-w-3xl space-y-4">
        <input type="hidden" name="id" value={post?.id ?? ""} />
        <div><label className="label" htmlFor="title">Title</label><input id="title" name="title" required defaultValue={post?.title} className="input" /></div>
        <div><label className="label" htmlFor="slug">URL slug</label><input id="slug" name="slug" defaultValue={post?.slug} placeholder="how-to-launch-your-site" className="input" /></div>
        <div><label className="label" htmlFor="excerpt">Excerpt</label><textarea id="excerpt" name="excerpt" rows={2} defaultValue={post?.excerpt} className="input py-2" /></div>
        <div>
          <label className="label" htmlFor="body">Body</label>
          <textarea id="body" name="body" rows={14} defaultValue={post?.body} className="input py-2 font-mono text-sm" />
          <p className="mt-1 text-xs text-slate-500">Separate paragraphs with a blank line. Start a line with “## ” for a heading.</p>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={post?.published} className="size-4 accent-brand-700" /> Published</label>
        <button className="btn-primary w-full sm:w-auto">Save post</button>
      </form>
      {post && (
        <form action={deletePost} className="mt-4">
          <input type="hidden" name="id" value={post.id} />
          <button className="btn-danger">Delete post</button>
        </form>
      )}
    </>
  );
}
