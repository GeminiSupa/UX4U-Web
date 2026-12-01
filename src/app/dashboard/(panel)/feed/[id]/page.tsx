import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { getPost } from "@/lib/feed";
import { FeedPostCard } from "@/components/FeedPost";

export const dynamic = "force-dynamic";

export default async function FeedPostPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const user = await requireArea("tasks", "view");
  const { id } = await params;
  const query = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const post = await getPost(id, user.id).catch(() => null);
  if (!post) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/dashboard/feed" className="text-sm text-ink/60 hover:text-ink">← Team feed</Link>
      {query.error ? <p className="mt-3 text-sm text-red-800" role="alert">{query.error === "gone" ? "That post was deleted." : "Something went wrong."}</p> : null}
      <div className="mt-3">
        <FeedPostCard post={post} me={user.id} moderate={can(user, "tasks", "edit")} full />
      </div>
    </div>
  );
}
