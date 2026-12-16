"use server";

import { redirect } from "next/navigation";

import type { FormState } from "@/components/form-status";
import { requireUserId } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import { parseNewBusiness } from "@/lib/validation/business";

const fail = (message: string): FormState => ({ ok: false, message });

export async function createBusiness(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireUserId();

  const input = parseNewBusiness(formData);
  if (!input.data) return fail(input.error);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_business", {
    p_name: input.data.name,
    p_slug: input.data.slug,
    p_primary_color: input.data.primary_color,
    p_stamps_required: input.data.stamps_required,
    p_reward_description: input.data.reward_description,
  });
  const status = (data as { status: string }[] | null)?.[0]?.status;

  if (status === "slug_taken") return fail("Esa dirección ya está en uso. Probá con otra.");
  if (error || status !== "ok") return fail("No se pudo crear el local.");

  redirect(`/app/owner/${input.data.slug}`);
}
