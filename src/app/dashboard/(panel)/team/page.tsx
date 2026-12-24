import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { ViewOnly } from "@/components/ViewOnly";
import { deleteTeam, saveTeam } from "@/lib/actions";
import { control } from "@/lib/ui";
import { ConfirmSubmit } from "@/components/careers/ConfirmSubmit";
import { SwitchForm } from "@/components/ToggleForm";
import { setPublished } from "@/lib/toggle-actions";
import { SubmitButton } from "@/components/SubmitButton";
import { getTeam } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireArea("team", "view");
  const canEdit = can(user, "team", "edit");
  const query = await searchParams;
  const team = await getTeam(false);

  return (
    <div>
      <fieldset disabled={!canEdit} className="m-0 min-w-0 border-0 p-0">
      <h1 className="font-serif text-2xl">Team</h1>
      <p className="mt-1 text-sm text-ink/65">Names, roles, and a photo. Photos are stored in the studio image bucket.</p>
      <ViewOnly show={!canEdit} />
      {query.error ? (
        <p className="mt-4 text-sm text-red-800">
          Could not save. If this was a photo, run the storage SQL in Supabase, then try again.
        </p>
      ) : null}
      {canEdit ? (
        <details className="mt-3 rounded-xl border border-ink/10 bg-white px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium">+ Add team member</summary>
          <form action={saveTeam} className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="text-sm">Name<input className={control} name="name" required /></label>
        <label className="text-sm">Role<input className={control} name="role" required /></label>
        <label className="text-sm md:col-span-2">Bio<textarea className={control} name="bio" rows={3} /></label>
        <label className="text-sm">Photo<input className={control} name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif" /></label>
        <label className="text-sm">Order<input className={control} name="sort_order" type="number" defaultValue={team.length + 1} /></label>
        <label className="flex items-end gap-2 text-sm"><input name="published" type="checkbox" defaultChecked /> Published</label>
        <div className="md:col-span-2"><SubmitButton label="Add team member" pendingLabel="Saving" dark /></div>
          </form>
        </details>
      ) : null}
      <div className="mt-3 space-y-1.5">
        {team.map((person) => (
          <div key={person.id} className="relative">
          {!person.id.startsWith("seed-") ? (
            <div className="absolute right-3 top-0 flex h-[60px] items-center">
              <SwitchForm action={setPublished} fields={{ kind: "team", id: person.id }} on={person.published} disabled={!canEdit} label={`${person.name}: show on the site`} text={person.published ? "Live" : "Hidden"} />
            </div>
          ) : null}
          <details className="rounded-xl border border-ink/10 bg-white px-3 py-2.5">
            <summary className="flex cursor-pointer items-center gap-3 text-sm pr-24">
              {person.photo_url ? (
                <img src={person.photo_url} alt="" className="h-10 w-10 rounded-full object-cover" />
              ) : (
                <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-xs text-lime">{person.name.slice(0, 1)}</span>
              )}
              <span>
                <span className="font-medium">{person.name}</span>
                <span className="text-ink/50"> — {person.role}</span>
              </span>
            </summary>
            <form action={saveTeam} className="mt-4 grid gap-3 md:grid-cols-2">
              <input type="hidden" name="id" value={person.id} />
              <input type="hidden" name="photo_url" value={person.photo_url} />
              <label className="text-sm">Name<input className={control} name="name" defaultValue={person.name} required /></label>
              <label className="text-sm">Role<input className={control} name="role" defaultValue={person.role} required /></label>
              <label className="text-sm md:col-span-2">Bio<textarea className={control} name="bio" rows={3} defaultValue={person.bio} /></label>
              <label className="text-sm">Replace photo<input className={control} name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif" /></label>
              <label className="text-sm">Order<input className={control} name="sort_order" type="number" defaultValue={person.sort_order} /></label>
              <label className="flex items-end gap-2 text-sm">
                <input name="published" type="checkbox" defaultChecked={person.published} /> Published
              </label>
              <div className="flex gap-3 md:col-span-2">
                <SubmitButton label="Save" pendingLabel="Saving" dark />
              </div>
            </form>
            {canEdit && !person.id.startsWith("seed-") ? (
              <form action={deleteTeam} className="mt-3">
                <input type="hidden" name="id" value={person.id} />
                <ConfirmSubmit label="Remove" question={`Remove ${person.name} for good? To take it off the site for now, use the switch instead.`} className="text-sm text-red-800 hover:underline" />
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
