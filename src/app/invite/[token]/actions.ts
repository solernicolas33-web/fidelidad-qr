"use server";

import { redirect } from "next/navigation";

import type { FormState } from "@/components/form-status";
import { requireUserId } from "@/lib/auth/user";
import { INVITE_PROBLEMS, isInviteToken } from "@/lib/invites";
import { createClient } from "@/lib/supabase/server";

const FAILED: FormState = { ok: false, message: "No se pudo aceptar la invitación." };

export async function acceptInvite(token: string): Promise<FormState> {
  await requireUserId();
  if (typeof token !== "string" || !isInviteToken(token)) return FAILED;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_staff_invite", { p_raw_token: token });
  const row = (data as { status: string; slug: string | null }[] | null)?.[0];
  if (error || !row) return FAILED;

  if (row.slug && (row.status === "ok" || row.status === "already_staff")) {
    redirect(`/app/staff/${row.slug}`);
  }

  const problem = INVITE_PROBLEMS[row.status];
  return problem ? { ok: false, message: `${problem.title}. ${problem.detail}` } : FAILED;
}
