"use client";

import { startTransition, useActionState, useRef, useState } from "react";

import { FormStatus, guard } from "@/components/form-status";
import { secondaryButton } from "@/components/ui";
import type { TeamMember } from "@/lib/data/types";

import { getMemberActivity, removeStaff, type MemberActivity } from "./actions";
import { InviteLink } from "./invite-link";

export function TeamList({ businessId, team }: { businessId: string; team: TeamMember[] }) {
  const [state, remove, pending] = useActionState(
    (_previous: Awaited<ReturnType<typeof removeStaff>>, membershipId: string) =>
      guard(() => removeStaff(businessId, membershipId)),
    null,
  );

  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<TeamMember | null>(null);
  const [activity, setActivity] = useState<MemberActivity | null>(null);

  function open(member: TeamMember) {
    setSelected(member);
    setActivity(null);
    dialog.current?.showModal();
    startTransition(async () => {
      try {
        setActivity(await getMemberActivity(businessId, member.user_id));
      } catch {
        setActivity({ ok: false, message: "No se pudo cargar. Revisá tu conexión." });
      }
    });
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-line rounded-2xl border border-line bg-surface-raised">
        {team.map((member) => {
          const name = member.full_name ?? "Sin nombre";
          return (
            <li key={member.membership_id} className="flex items-center gap-3 p-3">
              <button
                type="button"
                onClick={() => open(member)}
                aria-label={`Ver historial de ${name}`}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium break-words">{name}</span>
                  <span className="text-sm text-muted">
                    {member.role === "owner" ? "Dueño" : "Empleado"}
                  </span>
                </span>
                <span aria-hidden className="text-xl text-muted">
                  ›
                </span>
              </button>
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
      <dialog
        ref={dialog}
        onClose={() => setSelected(null)}
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
        aria-labelledby="activity-title"
        className="m-auto max-h-[85dvh] w-[min(32rem,calc(100vw-1.5rem))] rounded-3xl border border-line bg-surface p-0 text-text backdrop:bg-black/60"
      >
        {selected && <Activity member={selected} activity={activity} onClose={() => dialog.current?.close()} />}
      </dialog>
    </div>
  );
}

function Activity({
  member,
  activity,
  onClose,
}: {
  member: TeamMember;
  activity: MemberActivity | null;
  onClose: () => void;
}) {
  return (
    <div className="flex max-h-[85dvh] flex-col">
      <div className="flex items-start gap-3 border-b border-line p-4">
        <div className="min-w-0 flex-1">
          <h3 id="activity-title" className="text-lg font-bold break-words">
            {member.full_name ?? "Sin nombre"}
          </h3>
          <p className="text-sm text-muted">
            Historial de QR · {member.role === "owner" ? "Dueño" : "Empleado"}
          </p>
        </div>
        <button type="button" onClick={onClose} className={secondaryButton}>
          Cerrar
        </button>
      </div>

      <div className="overflow-y-auto p-4">
        {!activity ? (
          <p role="status" className="text-muted">
            Cargando…
          </p>
        ) : !activity.ok ? (
          <p role="alert" className="font-medium">
            ⚠ {activity.message}
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-3 gap-2 text-center">
              {[
                ["Sellos hoy", activity.summary.stampsToday],
                ["Canjes hoy", activity.summary.redeemsToday],
                ["Total histórico", activity.summary.stampsTotal],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-line bg-surface-raised p-2">
                  <dd className="text-2xl font-bold tabular-nums">{value}</dd>
                  <dt className="text-xs text-muted">{label}</dt>
                </div>
              ))}
            </dl>
            <p className="mt-1 text-xs text-muted">
              El total son sellos dados; además hizo {activity.summary.redeemsTotal}{" "}
              {activity.summary.redeemsTotal === 1 ? "canje" : "canjes"}. “Hoy” es en hora de
              Buenos Aires.
            </p>

            {activity.entries.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-line p-4 text-center text-muted">
                Todavía no registró sellos ni canjes.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-line">
                {activity.entries.map((entry) => (
                  <li key={entry.id} className="flex justify-between gap-3 py-2">
                    <span className="font-medium">{entry.label}</span>
                    <time className="shrink-0 text-sm text-muted tabular-nums">{entry.when}</time>
                  </li>
                ))}
              </ul>
            )}
            {activity.truncated && (
              <p className="mt-2 text-xs text-muted">Se muestran los últimos 100 movimientos.</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
