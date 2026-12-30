"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { dueWords, kindOf, moveProblem, nameOf, STAGES, type PieceCard, type Stage } from "@/lib/studio/shared";

type Face = { name: string; color: string };

/** Five coloured columns. Drag a card with a mouse, or choose where it goes on a phone. */
export function Board({ cards: fromServer, brands, manage, today, showBrand }: { cards: PieceCard[]; brands: Record<string, Face>; manage: boolean; today: string; showBrand: boolean }) {
  const router = useRouter();
  const [cards, setCards] = useState(fromServer);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => setCards(fromServer), [fromServer]);
  // Coming back to this tab shows what others did meanwhile.
  useEffect(() => {
    const look = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [router]);

  const column = (stage: Stage) => cards.filter((card) => card.stage === stage).sort((a, b) => a.position - b.position);

  async function drop(to: Stage, before: string | null, id = dragging) {
    setDragging(null);
    setOver(null);
    const card = cards.find((one) => one.id === id);
    if (!card || before === card.id) return;
    const problem = moveProblem(card.stage, to, manage);
    if (problem) return setError(problem);
    const list = column(to).filter((one) => one.id !== card.id);
    const index = before ? list.findIndex((one) => one.id === before) : list.length;
    const prev = list[index - 1]?.position;
    const next = list[index]?.position;
    const position = prev === undefined && next === undefined ? Date.now() / 1000 : prev === undefined ? next! - 1 : next === undefined ? prev + 1 : (prev + next) / 2;
    const undo = cards;
    setCards(cards.map((one) => (one.id === card.id ? { ...one, stage: to, position } : one)));
    setError("");
    try {
      const response = await fetch(`/api/studio/${card.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "stage", from: card.stage, to, position }) });
      const answer = (await response.json()) as { ok: boolean; error?: string };
      if (!answer.ok) throw new Error(answer.error);
      router.refresh();
    } catch (problem) {
      setCards(undo);
      setError((problem instanceof Error && problem.message) || "Could not move it. Try again.");
    }
  }

  return (
    <div>
      {error ? <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p> : null}
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:-mx-5 sm:px-5 lg:mx-0 lg:snap-none lg:px-0">
        {STAGES.map((stage) => {
          const list = column(stage.id);
          return (
            <section
              key={stage.id}
              aria-label={stage.label}
              onDragOver={(event) => {
                if (!dragging) return;
                event.preventDefault();
                setOver(stage.id);
              }}
              onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node) && setOver(null)}
              onDrop={(event) => {
                event.preventDefault();
                void drop(stage.id, null);
              }}
              className={`flex w-[82vw] max-w-[300px] shrink-0 snap-center flex-col rounded-2xl p-2.5 lg:w-auto lg:min-w-[200px] lg:max-w-none lg:flex-1 ${over === stage.id ? "ring-2 ring-moss" : ""}`}
              style={{ background: stage.tint }}
            >
              <header className="px-1 pb-2">
                <h2 className="flex items-center gap-2 text-sm font-medium">
                  <span aria-hidden className="h-3 w-3 rounded-[3px]" style={{ background: stage.dot }} />
                  {stage.label} <span className="text-ink/60">{list.length}</span>
                </h2>
                <p className="mt-0.5 text-xs text-ink/65">{stage.hint}</p>
              </header>
              <ol className="space-y-2">
                {list.map((card) => {
                  const kind = kindOf(card.kind);
                  const due = dueWords(card.due_on, card.stage, today);
                  const brand = brands[card.brand_id];
                  return (
                    <li
                      key={card.id}
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", card.id);
                        setDragging(card.id);
                      }}
                      onDragEnd={() => { setDragging(null); setOver(null); }}
                      onDrop={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        void drop(stage.id, card.id);
                      }}
                      className={`relative rounded-xl border bg-white p-3 hover:border-ink/30 ${card.title ? "border-ink/10" : "border-dashed border-ink/30"} ${dragging === card.id ? "opacity-40" : ""}`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded px-1.5 py-0.5 font-medium" style={{ background: kind.tint }}>{kind.label}</span>
                        {showBrand && brand ? <span className="flex items-center gap-1 text-ink/70"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: brand.color }} />{brand.name}</span> : null}
                        {card.returned ? <span className="rounded bg-red-100 px-1.5 py-0.5 font-medium text-red-900">Sent back</span> : null}
                      </div>
                      {/* The link covers the card, so all of it opens the piece. */}
                      <Link href={`/dashboard/studio/${card.id}`} draggable={false} dir="auto" className={`mt-1.5 block text-sm leading-snug after:absolute after:inset-0 after:rounded-xl ${card.title ? "font-medium" : "text-ink/65"}`}>{nameOf(card)}</Link>
                      {card.hook ? <p dir="auto" className="mt-1 line-clamp-2 text-xs text-ink/65">“{card.hook}”</p> : null}
                      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                        <span className={due.tone === "late" ? "font-medium text-red-800" : due.tone === "soon" ? "font-medium text-amber-900" : "text-ink/65"}>{due.text}</span>
                        <span className="flex items-center gap-2 text-ink/70">
                          {card.openNotes ? <span className="rounded-sm bg-[#fff1b8] px-1.5 py-0.5" title="Open sticky notes">{card.openNotes}<span aria-hidden> ▪</span><span className="sr-only"> open notes</span></span> : null}
                          <span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-[10px] text-lime" title={card.assignee_name || "Nobody yet"}><span className="sr-only">{card.assignee_name || "Nobody yet"}</span><span aria-hidden>{(card.assignee_name || "?").slice(0, 1).toUpperCase()}</span></span>
                        </span>
                      </div>
                      {/* Dragging needs a mouse, so touch screens get a list. */}
                      <label className="relative z-10 mt-2 flex items-center gap-2 text-xs text-ink/65 [@media(hover:hover)]:hidden">
                        Move to
                        <select value={stage.id} onChange={(event) => void drop(event.target.value as Stage, null, card.id)} className="min-w-0 flex-1 rounded-lg border border-ink/15 bg-white px-2">
                          {STAGES.filter((one) => one.id === stage.id || !moveProblem(stage.id, one.id, manage)).map((one) => <option key={one.id} value={one.id}>{one.label}</option>)}
                        </select>
                      </label>
                    </li>
                  );
                })}
              </ol>
              {!list.length ? <p className="py-6 text-center text-xs text-ink/60">Nothing here</p> : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
