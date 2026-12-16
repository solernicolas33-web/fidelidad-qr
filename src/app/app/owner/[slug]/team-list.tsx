"use client";

import { useActionState } from "react";

import { FormStatus, guard } from "@/components/form-status";
import { secondaryButton } from "@/components/ui";
import type { TeamMember } from "@/lib/data/types";

import { removeStaff } from "./actions";
import { InviteLink } from "./invite-link";

export function TeamList({ businessId, team }: { businessId: string; team: TeamMember[] }) {
  const [state, remove, pending] = useActionState(
    (_previous: Awaited<ReturnType<typeof removeStaff>>, membershipId: string) =>
      guard(() => removeStaff(businessId, membershipId)),
    null,
  );

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-line rounded-2xl border border-line bg-surface-raised">
        {team.map((member) => {
          const name = member.full_name ?? "Sin nombre";
          return (
            <li key={member.membership_id} className="flex items-center gap-3 p-3">
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">{name}</span>
                <span className="text-sm text-muted">
                  {member.role === "owner" ? "Dueño" : "Empleado"}
                </span>
              </span>
              {member.role === "staff" && (
                <form
                  action={() => {
                    if (window.confirm(`¿Quitar a ${name} del equipo?`)) {
                      remove(member.membership_id);
                    }
                  }}
                >
                  <button type="submit" disabled={pending} className={secondaryButton}>
                    Quitar
                  </button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      <FormStatus state={state} />
      <InviteLink businessId={businessId} />
    </div>
  );
}
