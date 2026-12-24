import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { ViewOnly } from "@/components/ViewOnly";
import { deleteOffer, saveOffer } from "@/lib/actions";
import { control } from "@/lib/ui";
import { ConfirmSubmit } from "@/components/careers/ConfirmSubmit";
import { SwitchForm } from "@/components/ToggleForm";
import { setPublished } from "@/lib/toggle-actions";
import { SubmitButton } from "@/components/SubmitButton";
import { getOffers } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function OffersPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireArea("offers", "view");
  const canEdit = can(user, "offers", "edit");
  const query = await searchParams;
  const offers = await getOffers(false);

  return (
    <div>
      <fieldset disabled={!canEdit} className="m-0 min-w-0 border-0 p-0">
      <h1 className="font-serif text-2xl">Offers</h1>
      <p className="mt-1 text-sm text-ink/65">The engagements on the home page. One point per line.</p>
      <ViewOnly show={!canEdit} />
      {query.error ? <p className="mt-4 text-sm text-red-800">Could not save that offer.</p> : null}
      {canEdit ? (
        <details className="mt-3 rounded-xl border border-ink/10 bg-white px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium">+ Add offer</summary>
          <form action={saveOffer} className="mt-3 grid gap-3">
        <label className="text-sm">Name<input className={control} name="name" required /></label>
        <label className="text-sm">Summary<textarea className={control} name="summary" rows={2} /></label>
        <label className="text-sm">Points<textarea className={control} name="points" rows={4} /></label>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-sm">Order<input className={control} name="sort_order" type="number" defaultValue={offers.length + 1} /></label>
          <label className="flex items-end gap-2 text-sm"><input name="published" type="checkbox" defaultChecked /> Published</label>
        </div>
        <SubmitButton label="Add offer" pendingLabel="Saving" dark />
          </form>
        </details>
      ) : null}
      <div className="mt-3 space-y-1.5">
        {offers.map((offer) => (
          <div key={offer.id} className="relative">
          {!offer.id.startsWith("seed-") ? (
            <div className="absolute right-3 top-0 flex h-11 items-center">
              <SwitchForm action={setPublished} fields={{ kind: "offers", id: offer.id }} on={offer.published} disabled={!canEdit} label={`${offer.name}: show on the site`} text={offer.published ? "Live" : "Hidden"} />
            </div>
          ) : null}
          <details className="rounded-xl border border-ink/10 bg-white px-3 py-2.5">
            <summary className="cursor-pointer text-sm font-medium pr-24">{offer.name}</summary>
            <form action={saveOffer} className="mt-4 grid gap-3">
              <input type="hidden" name="id" value={offer.id} />
              <label className="text-sm">Name<input className={control} name="name" defaultValue={offer.name} required /></label>
              <label className="text-sm">Summary<textarea className={control} name="summary" rows={2} defaultValue={offer.summary} /></label>
              <label className="text-sm">Points<textarea className={control} name="points" rows={4} defaultValue={offer.points} /></label>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="text-sm">Order<input className={control} name="sort_order" type="number" defaultValue={offer.sort_order} /></label>
                <label className="flex items-end gap-2 text-sm">
                  <input name="published" type="checkbox" defaultChecked={offer.published} /> Published
                </label>
              </div>
              <SubmitButton label="Save offer" pendingLabel="Saving" dark />
            </form>
            {canEdit && !offer.id.startsWith("seed-") ? (
              <form action={deleteOffer} className="mt-3">
                <input type="hidden" name="id" value={offer.id} />
                <ConfirmSubmit label="Remove" question={`Remove ${offer.name} for good? To take it off the site for now, use the switch instead.`} className="text-sm text-red-800 hover:underline" />
              </form>
            ) : null}
          </details>
          </div>
        ))}
      </div>
      </fieldset>
    </div>
  );
}
