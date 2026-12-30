import Link from "next/link";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { contentPeople, daysSent, listBrands, listCards, STUDIO, STUDIO_SETUP } from "@/lib/studio/store";
import { addDays, dayLabel, dueWords, isDay, kindOf, mondayOf, nameOf, stageOf, studioDay, writerDone, type PieceCard } from "@/lib/studio/shared";
import { colorOf } from "@/lib/workspace-shared";
import { AutoForm } from "@/components/AutoForm";
import { Board } from "@/components/studio/Board";
import { NewPiece, NewPieceButton } from "@/components/studio/NewPiece";

export const dynamic = "force-dynamic";

type Query = { brand?: string; view?: string; who?: string; week?: string };
const VIEWS = [
  { id: "board", label: "Board" },
  { id: "week", label: "Week" },
  { id: "tracker", label: "Tracker" }
] as const;

function href(query: Query, change: Partial<Query> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...query, ...change })) if (value) params.set(key, value);
  const text = params.toString();
  return `${STUDIO}${text ? `?${text}` : ""}`;
}

export default async function StudioPage({ searchParams }: { searchParams: Promise<Query> }) {
  const user = await requireArea("content", "view");
  const manage = can(user, "content", "edit");
  const query = await searchParams;
  const { ready, brands } = await listBrands();
  if (!ready) {
    return (
      <div>
        <h1 className="font-serif text-2xl">Content studio</h1>
        <p className="mt-4 rounded-lg border border-amber-800/20 bg-amber-50 px-4 py-3 text-sm">{STUDIO_SETUP}</p>
      </div>
    );
  }
  const [cards, people] = await Promise.all([listCards(), contentPeople()]);
  const today = studioDay();
  const view = VIEWS.some((one) => one.id === query.view) ? query.view! : "board";
  const brand = brands.find((one) => one.id === query.brand);
  const active = brands.filter((one) => !one.archived);
  const hidden = new Set(brands.filter((one) => one.archived).map((one) => one.id));
  const inBrand = cards.filter((card) => (brand ? card.brand_id === brand.id : !hidden.has(card.brand_id)));
  const who = query.who || "";
  const visible = inBrand.filter((card) => !who || card.assignee_id === (who === "me" ? user.id : who));
  const faces = Object.fromEntries(brands.map((one) => [one.id, { name: one.name, color: colorOf(one.color) }]));

  const mine = cards.filter((card) => card.assignee_id === user.id && !hidden.has(card.brand_id));
  const todo = mine
    .filter((card) => !writerDone(card.stage) && (card.returned || (card.due_on && card.due_on <= today)))
    .sort((a, b) => Number(b.returned) - Number(a.returned) || (a.due_on || "9").localeCompare(b.due_on || "9"));
  const dueToday = mine.filter((card) => card.due_on === today);
  const doneToday = dueToday.length > 0 && !todo.length;
  const toReview = manage ? cards.filter((card) => card.stage === "review" && card.assignee_id !== user.id && !hidden.has(card.brand_id)) : [];

  const monday = mondayOf(isDay(query.week) ? query.week : today);
  const thisMonday = mondayOf(today);
  const kept: Query = { brand: brand?.id, view: view === "board" ? undefined : view, who: who || undefined, week: view === "week" && monday !== thisMonday ? monday : undefined };
  const from = view === "week" && monday >= thisMonday ? monday : thisMonday;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-serif text-2xl">{brand ? brand.name : "Content studio"}</h1>
          <p className="mt-1 text-sm text-ink/65">Posts, carousels, reels and blogs, from first idea to posted.</p>
        </div>
        <div className="flex gap-2 text-sm">
          {manage ? <Link href={`${STUDIO}/brands`} className="rounded-full border border-ink/15 px-4 py-2">Brands</Link> : null}
          {active.length && !user.bootstrap ? <NewPieceButton className="rounded-full bg-lime px-5 py-2 font-medium">+ New idea</NewPieceButton> : null}
        </div>
      </div>

      <nav aria-label="Brands" className="mt-4 flex gap-2 overflow-x-auto pb-1 text-sm">
        {[{ id: "", name: "All brands", color: "" }, ...active].map((one) => {
          const on = (brand?.id || "") === one.id;
          const count = cards.filter((card) => (one.id ? card.brand_id === one.id : !hidden.has(card.brand_id)) && card.stage !== "posted").length;
          return (
            <Link key={one.id} href={href(kept, { brand: one.id || undefined })} aria-current={on ? "page" : undefined} className={`flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 ${on ? "border-ink bg-ink text-paper" : "border-ink/15 bg-white hover:border-ink/30"}`}>
              {one.color ? <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: colorOf(one.color) }} /> : null}
              {one.name} <span className={on ? "text-paper/70" : "text-ink/60"}>{count}</span>
            </Link>
          );
        })}
      </nav>

      {todo.length ? (
        <Strip title={`For you now · ${todo.length}`} cards={todo} today={today} faces={faces} tint="#fff8e1" />
      ) : doneToday ? (
        <p className="mt-4 rounded-2xl bg-[#e2f3e8] px-4 py-3 text-sm"><strong className="font-medium">Done for today.</strong> Everything due today is sent for review.</p>
      ) : null}
      {toReview.length ? <Strip title={`Waiting for your review · ${toReview.length}`} cards={toReview} today={today} faces={faces} tint="#efe7fb" /> : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <AutoForm action={STUDIO} className="text-sm">
          {Object.entries(kept).map(([key, value]) => (value && key !== "who" ? <input key={key} type="hidden" name={key} value={value} /> : null))}
          <select key={who} name="who" defaultValue={who} aria-label="Whose work" className="rounded-full border border-ink/15 bg-white px-3 py-1.5">
            <option value="">Everyone</option>
            <option value="me">Only mine</option>
            {people.filter((person) => person.id !== user.id).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </AutoForm>
        <nav aria-label="View" className="flex rounded-full border border-ink/15 bg-white p-0.5 text-sm">
          {VIEWS.map((one) => (
            <Link key={one.id} href={href(kept, { view: one.id === "board" ? undefined : one.id, week: undefined })} aria-current={view === one.id ? "page" : undefined} className={`rounded-full px-2.5 py-1 sm:px-3.5 ${view === one.id ? "bg-ink text-paper" : "text-ink/70"}`}>{one.label}</Link>
          ))}
        </nav>
      </div>

      <div className="mt-3">
        {!cards.length ? (
          <div className="mb-3 rounded-2xl border border-dashed border-ink/20 bg-white/60 px-6 py-8 text-center">
            <p className="font-serif text-xl">Start with one idea</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-ink/65">Write a rough idea or paste a sample video. Or choose a few days, and each one becomes an empty slot to fill.</p>
          </div>
        ) : null}
        {view === "week" ? (
          <Week cards={visible} monday={monday} today={today} faces={faces} showBrand={!brand} links={{ prev: href(kept, { week: addDays(monday, -7) }), next: href(kept, { week: addDays(monday, 7) }), now: monday === thisMonday ? "" : href(kept, { week: undefined }) }} canAdd={!user.bootstrap && active.length > 0} />
        ) : view === "tracker" ? (
          <Tracker cards={visible} today={today} faces={faces} sent={await daysSent(user.id)} />
        ) : (
          <Board cards={visible} brands={faces} manage={manage} today={today} showBrand={!brand} />
        )}
      </div>

      {active.length && !user.bootstrap ? <NewPiece brands={active.map(({ id, name }) => ({ id, name }))} brandId={brand?.archived ? undefined : brand?.id} people={people} me={user.id} manage={manage} days={Array.from({ length: 14 }, (_, index) => addDays(from, index))} /> : null}
    </div>
  );
}

type Faces = Record<string, { name: string; color: string }>;

function Strip({ title, cards, today, faces, tint }: { title: string; cards: PieceCard[]; today: string; faces: Faces; tint: string }) {
  return (
    <section className="mt-4 rounded-2xl p-3" style={{ background: tint }}>
      <h2 className="px-1 text-sm font-medium">{title}</h2>
      <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
        {cards.slice(0, 12).map((card) => {
          const due = dueWords(card.due_on, card.stage, today);
          return (
            <li key={card.id} className="shrink-0">
              <Link href={`${STUDIO}/${card.id}`} className="block w-56 rounded-xl border border-ink/10 bg-white px-3 py-2 hover:border-ink/30">
                <span dir="auto" className="block truncate text-sm font-medium">{nameOf(card)}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink/65">
                  <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: faces[card.brand_id]?.color }} />
                  <span className="truncate">{faces[card.brand_id]?.name}</span>
                  <span className={`ml-auto shrink-0 ${card.returned || due.tone === "late" ? "font-medium text-red-800" : ""}`}>{card.returned ? "Sent back" : card.stage === "review" ? card.assignee_name.split(" ")[0] : due.text}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Week({ cards, monday, today, faces, showBrand, links, canAdd }: { cards: PieceCard[]; monday: string; today: string; faces: Faces; showBrand: boolean; links: { prev: string; next: string; now: string }; canAdd: boolean }) {
  const days = Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  const planned = cards.filter((card) => card.due_on && card.due_on >= monday && card.due_on <= days[6]);
  const sent = planned.filter((card) => writerDone(card.stage)).length;
  const undated = cards.filter((card) => !card.due_on && !writerDone(card.stage)).length;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p><span className="font-medium">{dayLabel(monday, { day: "numeric", month: "short" })} – {dayLabel(days[6], { day: "numeric", month: "short" })}</span> <span className="text-ink/65">· {planned.length ? `${sent} of ${planned.length} sent for review` : "nothing planned"}{undated ? ` · ${undated} without a day` : ""}</span></p>
        <nav aria-label="Week" className="flex gap-2">
          <Link href={links.prev} className="rounded-full border border-ink/15 bg-white px-3 py-1">← Earlier</Link>
          {links.now ? <Link href={links.now} className="rounded-full border border-ink/15 bg-white px-3 py-1">This week</Link> : null}
          <Link href={links.next} className="rounded-full border border-ink/15 bg-white px-3 py-1">Later →</Link>
        </nav>
      </div>
      <ol className="mt-3 grid gap-2 md:grid-cols-4 xl:grid-cols-7">
        {days.map((day) => (
          <li key={day} aria-label={dayLabel(day)} className={`flex flex-col rounded-2xl border p-2 xl:min-h-[260px] ${day === today ? "border-ink/40 bg-white" : "border-ink/10 bg-white/50"}`}>
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm"><span className="font-medium">{dayLabel(day, { weekday: "short" })}</span> <span className={day === today ? "rounded-full bg-lime px-2 py-0.5 font-medium" : "text-ink/65"}>{dayLabel(day, { day: "numeric" })}</span>{day === today ? <span className="sr-only"> Today</span> : null}</h2>
              {canAdd ? <NewPieceButton day={day} label={`Add for ${dayLabel(day)}`} className="grid h-8 w-8 place-items-center rounded-full text-lg leading-none text-ink/60 hover:bg-ink/5 hover:text-ink">+</NewPieceButton> : null}
            </div>
            <ul className="mt-1.5 space-y-1.5">
              {planned.filter((card) => card.due_on === day).map((card) => {
                const stage = stageOf(card.stage);
                const late = !writerDone(card.stage) && day < today;
                return (
                  <li key={card.id}>
                    <Link href={`${STUDIO}/${card.id}`} className={`block rounded-lg px-2.5 py-2 text-xs hover:brightness-95 ${card.title ? "" : "border border-dashed border-ink/30"}`} style={{ background: kindOf(card.kind).tint }}>
                      <span dir="auto" className={`line-clamp-2 text-sm leading-snug ${card.title ? "font-medium" : "text-ink/70"}`}>{nameOf(card)}</span>
                      {showBrand ? <span className="mt-1 flex items-center gap-1 text-ink/70"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: faces[card.brand_id]?.color }} />{faces[card.brand_id]?.name}</span> : null}
                      <span className={`mt-1 block ${late || card.returned ? "font-medium text-red-800" : "text-ink/70"}`}>{writerDone(card.stage) ? "✓ " : ""}{card.returned ? "Sent back" : late ? "Late" : stage.one}{card.assignee_name ? ` · ${card.assignee_name.split(" ")[0]}` : ""}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Tracker({ cards, today, faces, sent }: { cards: PieceCard[]; today: string; faces: Faces; sent: { from: string; counts: Record<string, number> } }) {
  const date = (value: string | null) => (value ? dayLabel(studioDay(value), { day: "numeric", month: "short" }) : "–");
  const rows = [...cards].sort((a, b) => Number(a.stage === "posted") - Number(b.stage === "posted") || (a.due_on || "9999").localeCompare(b.due_on || "9999"));
  const total = Object.values(sent.counts).reduce((sum, count) => sum + count, 0);
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_230px]">
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-white">
        <table className="stack w-full min-w-[720px] text-left text-sm">
          <thead className="bg-[#fde8e2] text-xs">
            <tr>{["Name", "Brand", "Writer", "Status", "Due", "Sent", "Approved", "Posted"].map((name) => <th key={name} className="px-3 py-2 font-medium">{name}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {rows.map((card) => {
              const stage = stageOf(card.stage);
              const due = dueWords(card.due_on, card.stage, today);
              return (
                <tr key={card.id} className="hover:bg-ink/[0.02]">
                  <td className="max-w-[280px] px-3 py-2"><Link href={`${STUDIO}/${card.id}`} dir="auto" className="font-medium hover:underline">{nameOf(card)}</Link> <span className="ml-1 rounded px-1.5 py-0.5 text-[11px]" style={{ background: kindOf(card.kind).tint }}>{kindOf(card.kind).label}</span></td>
                  <td data-label="Brand" className="px-3 py-2"><span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: faces[card.brand_id]?.color }} />{faces[card.brand_id]?.name}</span></td>
                  <td data-label="Writer" className="px-3 py-2 text-ink/70">{card.assignee_name || "Nobody yet"}</td>
                  <td data-label="Status" className="px-3 py-2"><span className="whitespace-nowrap rounded px-2 py-0.5 text-xs" style={{ background: card.returned ? "#fee2e2" : stage.tint }}>{card.returned ? "Sent back" : stage.one}</span></td>
                  <td data-label="Due" className={`whitespace-nowrap px-3 py-2 ${due.tone === "late" ? "font-medium text-red-800" : "text-ink/70"}`}>{card.due_on ? dayLabel(card.due_on, { day: "numeric", month: "short" }) : "–"}{due.tone === "late" ? " · late" : ""}</td>
                  <td data-label="Sent" className="whitespace-nowrap px-3 py-2 text-ink/70">{date(card.submitted_at)}</td>
                  <td data-label="Approved" className="whitespace-nowrap px-3 py-2 text-ink/70">{date(card.approved_at)}</td>
                  <td data-label="Posted" className="whitespace-nowrap px-3 py-2 text-ink/70">{date(card.posted_at)}</td>
                </tr>
              );
            })}
            {!rows.length ? <tr><td colSpan={8} className="px-3 py-8 text-center text-ink/60">Nothing here yet.</td></tr> : null}
          </tbody>
        </table>
      </div>
      <section className="rounded-2xl border border-ink/10 bg-white p-4">
        <h2 className="text-sm font-medium">Your writing days</h2>
        <p className="mt-0.5 text-xs text-ink/65">{total ? `${total} sent for review in five weeks` : "Days you send work appear here"}</p>
        <div className="mt-3 grid max-w-[210px] grid-cols-7 gap-1 text-center text-[10px] text-ink/60">
          {["M", "T", "W", "T", "F", "S", "S"].map((name, index) => <span key={index} aria-hidden>{name}</span>)}
          {Array.from({ length: 35 }, (_, index) => {
            const day = addDays(sent.from, index);
            const count = sent.counts[day] || 0;
            const label = `${dayLabel(day)}: ${count} sent`;
            return <span key={day} title={label} className={`aspect-square rounded-[4px] ${day === today ? "ring-1 ring-ink/50" : ""}`} style={{ background: count > 1 ? "#a8431f" : count ? "#d97a55" : day > today ? "transparent" : "#eee8df" }}>{count ? <span className="sr-only">{label}</span> : null}</span>;
          })}
        </div>
      </section>
    </div>
  );
}
