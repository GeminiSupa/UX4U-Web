"use client";

import { useState } from "react";
import { AccessGrid } from "@/components/AccessGrid";
import type { Permissions, Role } from "@/lib/access";
import { control } from "@/lib/ui";

/** Role picker with the area choices under it. Owners can open everything, so the choices only show for members. */
export function RoleAccess({ idPrefix, role: savedRole, permissions, columns, children }: {
  idPrefix: string;
  role: Role;
  permissions?: Permissions;
  columns: string;
  /** The other fields that share the row with the role. */
  children: React.ReactNode;
}) {
  const [role, setRole] = useState<Role>(savedRole);
  return (
    <>
      <div className={`grid gap-3 ${columns}`}>
        {children}
        <label className="text-sm">
          Role
          <select className={control} name="role" value={role} onChange={(event) => setRole(event.target.value === "owner" ? "owner" : "member")}>
            <option value="member">Member: only the areas you choose</option>
            <option value="owner">Owner: everything</option>
          </select>
        </label>
      </div>
      {role === "owner" ? (
        <p className="rounded-lg border border-ink/10 bg-ink/[0.03] px-3 py-2.5 text-sm text-ink/70">
          Owners can view and edit everything, including people. To limit someone to certain areas, change their role to Member.
        </p>
      ) : (
        <AccessGrid idPrefix={idPrefix} permissions={permissions} />
      )}
    </>
  );
}
