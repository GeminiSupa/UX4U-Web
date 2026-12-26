import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { ViewOnly } from "@/components/ViewOnly";
import { deleteProject, saveProject } from "@/lib/actions";
import { control } from "@/lib/ui";
import { ConfirmSubmit } from "@/components/careers/ConfirmSubmit";
import { SwitchForm } from "@/components/ToggleForm";
import { setPublished } from "@/lib/toggle-actions";
import { SubmitButton } from "@/components/SubmitButton";
import { getProjects } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireArea("projects", "view");
  const canEdit = can(user, "projects", "edit");
  const query = await searchParams;
  const projects = await getProjects(false);

  return (
    <div>
      <fieldset disabled={!canEdit} className="m-0 min-w-0 border-0 p-0">
      <h1 className="font-serif text-2xl">Case studies</h1>
      <p className="mt-1 max-w-xl text-sm text-ink/65">
        One feature per line. Paste an image URL when you have a screenshot; it shows on the work page.
      </p>
      <ViewOnly show={!canEdit} />
      {query.error ? <p className="mt-4 text-sm text-red-800">Could not save that case study.</p> : null}
      {canEdit ? (
        <details className="mt-3 rounded-xl border border-ink/10 bg-white px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium">+ Add a case study</summary>
          <form action={saveProject} className="mt-3 grid gap-3">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-sm">Name<input className={control} name="name" required /></label>
          <label className="text-sm">URL<input className={control} name="url" placeholder="https://" required /></label>
        </div>
        <label className="text-sm">Summary<textarea className={control} name="summary" rows={2} /></label>
        <label className="text-sm">Features, one per line<textarea className={control} name="features" rows={4} /></label>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-sm">Services<input className={control} name="services" placeholder="Product, SEO" /></label>
          <label className="text-sm">Image URL<input className={control} name="image_url" /></label>
          <label className="text-sm">Or upload an image<input className={control} name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" /></label>
          <label className="text-sm">Order<input className={control} name="sort_order" type="number" defaultValue={projects.length + 1} /></label>
          <label className="flex items-end gap-2 text-sm"><input name="published" type="checkbox" defaultChecked /> Published</label>
        </div>
        <SubmitButton label="Add case study" pendingLabel="Saving" dark />
          </form>
        </details>
      ) : null}
      <div className="mt-3 space-y-1.5">
        {projects.map((project) => (
          <div key={project.id} className="relative">
          {!project.id.startsWith("seed-") ? (
            <div className="absolute right-3 top-0 flex h-11 items-center">
              <SwitchForm action={setPublished} fields={{ kind: "projects", id: project.id }} on={project.published} disabled={!canEdit} label={`${project.name}: show on the site`} text={project.published ? "Live" : "Hidden"} />
            </div>
          ) : null}
          <details className="rounded-xl border border-ink/10 bg-white px-3 py-2.5">
            <summary className="cursor-pointer text-sm font-medium pr-24">{project.name}</summary>
            <form action={saveProject} className="mt-4 grid gap-3">
              <input type="hidden" name="id" value={project.id} />
              <div className="grid gap-3 md:grid-cols-2">
                <label className="text-sm">Name<input className={control} name="name" defaultValue={project.name} required /></label>
                <label className="text-sm">URL<input className={control} name="url" defaultValue={project.url} required /></label>
              </div>
              <label className="text-sm">Summary<textarea className={control} name="summary" rows={2} defaultValue={project.summary} /></label>
              <label className="text-sm">Features<textarea className={control} name="features" rows={5} defaultValue={project.features} /></label>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="text-sm">Services<input className={control} name="services" defaultValue={project.services} /></label>
                <label className="text-sm">Image URL<input className={control} name="image_url" defaultValue={project.image_url} /></label>
                <label className="text-sm">Or upload an image<input className={control} name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" /></label>
                <label className="text-sm">Order<input className={control} name="sort_order" type="number" defaultValue={project.sort_order} /></label>
                <label className="flex items-end gap-2 text-sm">
                  <input name="published" type="checkbox" defaultChecked={project.published} /> Published
                </label>
              </div>
              <SubmitButton label="Save project" pendingLabel="Saving" dark />
            </form>
            {canEdit && !project.id.startsWith("seed-") ? (
              <form action={deleteProject} className="mt-3">
                <input type="hidden" name="id" value={project.id} />
                <ConfirmSubmit label="Remove" question={`Remove ${project.name} for good? To take it off the site for now, use the switch instead.`} className="text-sm text-red-800 hover:underline" />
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
