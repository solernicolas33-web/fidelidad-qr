"use client";

import { useActionState } from "react";

import { FormStatus, guard } from "@/components/form-status";
import { primaryButton } from "@/components/ui";

import { acceptInvite } from "./actions";

export function AcceptButton({ token }: { token: string }) {
  const [state, accept, pending] = useActionState(() => guard(() => acceptInvite(token)), null);

  return (
    <form action={accept} className="space-y-3">
      <FormStatus state={state} />
      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? "Sumándote…" : "Unirme al equipo"}
      </button>
    </form>
  );
}
