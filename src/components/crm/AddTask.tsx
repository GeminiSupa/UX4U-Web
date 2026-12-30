import { SubmitButton } from "@/components/SubmitButton";
import { can, type StaffUser } from "@/lib/access";
import { aboutHref, type AboutKind } from "@/lib/crm-shared";
import { createTask } from "@/lib/team-actions";
import { staffDirectory } from "@/lib/team";
import { control } from "@/lib/ui";

/** Hands work about a customer or applicant to someone. The task keeps a link back to this page. */
export async function AddTask({ user, kind, id, title, client = "" }: { user: StaffUser; kind: AboutKind; id: string; title: string; client?: string }) {
  if (!can(user, "tasks", "view") || user.bootstrap) return null;
  const manage = can(user, "tasks", "edit");
  const back = aboutHref(kind, id);
  const people = manage ? await staffDirectory().catch(() => []) : [];
  return (
    <details className="rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm">
      <summary className="cursor-pointer py-1 font-medium">Add a task</summary>
      <form action={createTask} className="mt-2 grid gap-3 pb-1 sm:grid-cols-2">
        <input type="hidden" name="about_kind" value={kind} />
        <input type="hidden" name="about_id" value={id} />
        <input type="hidden" name="client" value={client} />
        <input type="hidden" name="next" value={`${back}${back.includes("?") ? "&" : "?"}saved=task`} />
        <label className="sm:col-span-2">What needs doing<input className={control} name="title" defaultValue={title} required maxLength={200} /></label>
        {manage ? (
          <label>
            Who
            <select className={control} name="assignee_id" defaultValue={user.id}>
              {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
        ) : null}
        <label>By<input className={control} name="due_at" type="date" /></label>
        <div className="sm:col-span-2"><SubmitButton label="Add task" pendingLabel="Adding" dark /></div>
      </form>
    </details>
  );
}
