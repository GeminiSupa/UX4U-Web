import { Fragment } from "react";
import { AREA_GROUPS, AREAS, levelOf, type Permissions } from "@/lib/access";

const LEVELS = [
  ["none", "No access"],
  ["view", "View"],
  ["edit", "Edit"]
] as const;

/** Radio grid that submits `perm_<area>` = none | view | edit. For members; owners always have full access. */
export function AccessGrid({ permissions = {}, idPrefix }: { permissions?: Permissions; idPrefix: string }) {
  const subject = { role: "member" as const, permissions };
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm">Page access</legend>
      <p className="mt-1 text-xs text-ink/60">Every page in the menu. People &amp; access is for owners only.</p>
      <div className="mt-2 overflow-x-auto rounded-lg border border-ink/10">
        <table className="w-full text-left sm:min-w-[460px] text-sm">
          <thead className="bg-ink/[0.03] text-xs text-ink/60">
            <tr>
              <th className="px-3 py-2 font-medium">Page</th>
              {LEVELS.map(([, label]) => (
                <th key={label} className="px-1 py-2 text-center font-medium sm:px-3">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {AREA_GROUPS.map((group) => (
            <Fragment key={group}>
            <tr className="border-t border-ink/10 bg-ink/[0.03]">
              <th scope="colgroup" colSpan={LEVELS.length + 1} className="px-3 py-1.5 text-xs font-medium text-ink/60">{group}</th>
            </tr>
            {AREAS.filter((area) => area.group === group).map((area) => {
              const current = levelOf(subject, area.id);
              return (
                <tr key={area.id} className="border-t border-ink/5">
                  <td className="px-3 py-2">
                    <span className="font-medium">{area.label}</span>
                    <span className="block text-xs text-ink/50">{area.hint}</span>
                  </td>
                  {LEVELS.map(([level, label]) => (
                    <td key={level} className="px-1 py-2 text-center sm:px-3">
                      <input
                        type="radio"
                        name={`perm_${area.id}`}
                        value={level}
                        defaultChecked={current === level}
                        aria-label={`${area.label}: ${label}`}
                        id={`${idPrefix}-${area.id}-${level}`}
                        className="h-5 w-5 accent-[#0f7a56] sm:h-4 sm:w-4"
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
            </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </fieldset>
  );
}
