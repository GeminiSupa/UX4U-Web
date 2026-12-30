import { notFound } from "next/navigation";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { contentPeople, listBrands, pieceState } from "@/lib/studio/store";
import { PieceEditor } from "@/components/studio/PieceEditor";

export const dynamic = "force-dynamic";

export default async function PiecePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireArea("content", "view");
  const { id } = await params;
  const [state, { brands }, people] = await Promise.all([pieceState(id, user), listBrands(), contentPeople()]);
  if (!state) notFound();
  return <PieceEditor key={id} start={state} brands={brands} people={people} me={user.id} manage={can(user, "content", "edit")} setup={Boolean(user.bootstrap)} />;
}
