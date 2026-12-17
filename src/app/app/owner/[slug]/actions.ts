"use server";

import { refresh } from "next/cache";

import type { FormState } from "@/components/form-status";
import { requireUserId } from "@/lib/auth/user";
import { STORE_BUCKET } from "@/lib/assets";
import { inspectImage, MAX_IMAGE_BYTES, MAX_IMAGE_SIDE } from "@/lib/images/inspect";
import { createClient } from "@/lib/supabase/server";
import { parseBusiness, parseOffer, UUID } from "@/lib/validation/business";
import { parseMenuItems } from "@/lib/validation/menu";

// Cada acción es un endpoint público: valida identidad, rol y entrada por su
// cuenta. RLS y las políticas de Storage lo vuelven a comprobar en la base.

const fail = (message: string): FormState => ({ ok: false, message });
const done = (message: string): FormState => {
  refresh();
  return { ok: true, message };
};
const DENIED = "No tenés permiso para cambiar este local.";

async function ownerClient(businessId: string) {
  if (typeof businessId !== "string" || !UUID.test(businessId)) return null;

  const userId = await requireUserId();
  const supabase = await createClient();
  const { data } = await supabase
    .from("memberships")
    .select("role")
    .eq("business_id", businessId)
    .eq("user_id", userId)
    .maybeSingle<{ role: string }>();

  return data?.role === "owner" ? supabase : null;
}

export async function updateBusiness(
  businessId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const supabase = await ownerClient(businessId);
  if (!supabase) return fail(DENIED);

  const input = parseBusiness(formData);
  if (!input.data) return fail(input.error);

  const { data, error } = await supabase
    .from("businesses")
    .update(input.data)
    .eq("id", businessId)
    .select("id");

  if (error || !data?.length) return fail("No se pudieron guardar los cambios.");
  return done("Cambios guardados.");
}

export async function uploadImage(
  businessId: string,
  kind: "logo" | "banner",
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const supabase = await ownerClient(businessId);
  if (!supabase || (kind !== "logo" && kind !== "banner")) return fail(DENIED);

  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) return fail("Elegí una imagen.");
  if (file.size > MAX_IMAGE_BYTES) return fail("La imagen no puede pesar más de 2 MB.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = inspectImage(bytes);
  if (!image) return fail("Solo se aceptan imágenes PNG, JPEG o WebP.");
  if (image.width > MAX_IMAGE_SIDE || image.height > MAX_IMAGE_SIDE) {
    return fail(`La imagen no puede superar ${MAX_IMAGE_SIDE} píxeles por lado.`);
  }

  // Nombre nuevo en cada subida, para que no quede la anterior en caché.
  const name = `${kind}-${crypto.randomUUID()}.${image.extension}`;
  const bucket = supabase.storage.from(STORE_BUCKET);
  const path = `${businessId}/${name}`;
  const upload = await bucket.upload(path, bytes, {
    contentType: image.type,
    cacheControl: "31536000",
  });
  if (upload.error) return fail("No se pudo subir la imagen.");

  const url = bucket.getPublicUrl(path).data.publicUrl;
  const { data, error } = await supabase
    .from("businesses")
    .update(kind === "logo" ? { logo_url: url } : { banner_url: url })
    .eq("id", businessId)
    .select("id");

  if (error || !data?.length) {
    await bucket.remove([path]);
    return fail("No se pudo guardar la imagen.");
  }

  // Las anteriores ya no se usan. Si falla el borrado, solo quedan huérfanas.
  const { data: files } = await bucket.list(businessId);
  const old = (files ?? [])
    .filter((entry) => entry.name.startsWith(`${kind}-`) && entry.name !== name)
    .map((entry) => `${businessId}/${entry.name}`);
  if (old.length) await bucket.remove(old);

  return done(kind === "logo" ? "Logo actualizado." : "Banner actualizado.");
}

export async function uploadMenuFile(
  businessId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const supabase = await ownerClient(businessId);
  if (!supabase) return fail(DENIED);

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Elegí una imagen o un PDF.");
  if (file.size > MAX_IMAGE_BYTES) return fail("El archivo no puede pesar más de 2 MB.");

  // El tipo sale del contenido, no del nombre ni del `Content-Type` del navegador.
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isPdf = new TextDecoder("latin1").decode(bytes.subarray(0, 5)) === "%PDF-";
  const image = isPdf ? null : inspectImage(bytes);
  if (!isPdf && !image) return fail("Solo se aceptan imágenes PNG, JPEG o WebP, o archivos PDF.");
  if (image && (image.width > MAX_IMAGE_SIDE || image.height > MAX_IMAGE_SIDE)) {
    return fail(`La imagen no puede superar ${MAX_IMAGE_SIDE} píxeles por lado.`);
  }

  const name = `menu-${crypto.randomUUID()}.${image ? image.extension : "pdf"}`;
  const bucket = supabase.storage.from(STORE_BUCKET);
  const path = `${businessId}/${name}`;
  const upload = await bucket.upload(path, bytes, {
    contentType: image ? image.type : "application/pdf",
    cacheControl: "31536000",
  });
  if (upload.error) return fail("No se pudo subir la carta.");

  const url = bucket.getPublicUrl(path).data.publicUrl;
  const { data, error } = await supabase
    .from("businesses")
    .update({ menu_image_url: url })
    .eq("id", businessId)
    .select("id");

  if (error || !data?.length) {
    await bucket.remove([path]);
    return fail("No se pudo guardar la carta.");
  }

  await removeMenuFiles(supabase, businessId, name);
  return done("Carta actualizada.");
}

export async function removeMenuFile(businessId: string): Promise<FormState> {
  const supabase = await ownerClient(businessId);
  if (!supabase) return fail(DENIED);

  const { data, error } = await supabase
    .from("businesses")
    .update({ menu_image_url: null })
    .eq("id", businessId)
    .select("id");

  if (error || !data?.length) return fail("No se pudo quitar la carta.");
  await removeMenuFiles(supabase, businessId, null);
  return done("Carta quitada.");
}

export async function saveMenuItems(
  businessId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const supabase = await ownerClient(businessId);
  if (!supabase) return fail(DENIED);

  const input = parseMenuItems(formData);
  if (!("data" in input)) return fail(input.error);

  const { data, error } = await supabase
    .from("businesses")
    .update({ menu_items: input.data })
    .eq("id", businessId)
    .select("id");

  if (error || !data?.length) return fail("No se pudieron guardar los ítems.");
  return done("Ítems guardados.");
}

/** Borra los archivos de carta salvo `keep`. Si falla, solo quedan huérfanos. */
async function removeMenuFiles(
  supabase: NonNullable<Awaited<ReturnType<typeof ownerClient>>>,
  businessId: string,
  keep: string | null,
) {
  const bucket = supabase.storage.from(STORE_BUCKET);
  const { data: files } = await bucket.list(businessId);
  const old = (files ?? [])
    .filter((entry) => entry.name.startsWith("menu-") && entry.name !== keep)
    .map((entry) => `${businessId}/${entry.name}`);
  if (old.length) await bucket.remove(old);
}

export async function removeStaff(businessId: string, membershipId: string): Promise<FormState> {
  const supabase = await ownerClient(businessId);
  if (!supabase || !UUID.test(membershipId)) return fail(DENIED);

  const { data, error } = await supabase
    .from("memberships")
    .delete()
    .eq("id", membershipId)
    .eq("business_id", businessId)
    .eq("role", "staff")
    .select("id");

  if (error || !data?.length) return fail("No se pudo quitar a esta persona.");
  return done("Ya no forma parte del equipo.");
}

export async function createOffer(
  businessId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const supabase = await ownerClient(businessId);
  if (!supabase) return fail(DENIED);

  const input = parseOffer(formData);
  if (!input.data) return fail(input.error);

  const { error } = await supabase
    .from("offers")
    .insert({ business_id: businessId, ...input.data });

  if (error) return fail("No se pudo crear la oferta.");
  return done("Oferta publicada.");
}

export async function setOfferActive(
  businessId: string,
  offerId: string,
  active: boolean,
): Promise<FormState> {
  const supabase = await ownerClient(businessId);
  if (!supabase || !UUID.test(offerId)) return fail(DENIED);

  const { data, error } = await supabase
    .from("offers")
    .update({ active: active === true })
    .eq("id", offerId)
    .eq("business_id", businessId)
    .select("id");

  if (error || !data?.length) return fail("No se pudo cambiar la oferta.");
  return done(active ? "Oferta activada." : "Oferta pausada.");
}

export type InviteResult =
  | { ok: true; token: string; expiresAt: string }
  | { ok: false; message: string };

export async function createStaffInvite(businessId: string): Promise<InviteResult> {
  const supabase = await ownerClient(businessId);
  if (!supabase) return { ok: false, message: DENIED };

  const { data, error } = await supabase.rpc("create_staff_invite", {
    p_business_id: businessId,
  });
  const row = (data as { status: string; token: string; expires_at: string }[] | null)?.[0];

  if (error || row?.status !== "ok") {
    return { ok: false, message: "No se pudo generar el enlace." };
  }
  return { ok: true, token: row.token, expiresAt: row.expires_at };
}

export type ActivityEntry = { id: string; when: string; label: string };
export type MemberActivity =
  | {
      ok: true;
      summary: { stampsToday: number; redeemsToday: number; stampsTotal: number; redeemsTotal: number };
      entries: ActivityEntry[];
      /** Hay más movimientos que los que se listan. */
      truncated: boolean;
    }
  | { ok: false; message: string };

const ACTIVITY_LIMIT = 100;
// La hora se da formateada desde el servidor, en la zona del local, no la del celular.
const whenFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

/** Solo lectura: resumen y movimientos de `ledger` que autorizó una persona del equipo. */
export async function getMemberActivity(
  businessId: string,
  userId: string,
): Promise<MemberActivity> {
  const supabase = await ownerClient(businessId);
  if (!supabase || typeof userId !== "string" || !UUID.test(userId)) {
    return { ok: false, message: DENIED };
  }

  const [summary, entries] = await Promise.all([
    supabase.rpc("member_activity_summary", { p_business_id: businessId, p_user_id: userId }),
    supabase
      .from("ledger")
      .select("id, type, delta, created_at")
      .eq("business_id", businessId)
      .eq("actor_id", userId)
      .order("created_at", { ascending: false })
      .limit(ACTIVITY_LIMIT + 1)
      .overrideTypes<{ id: string; type: "stamp" | "redeem"; delta: number; created_at: string }[], { merge: false }>(),
  ]);

  const row = (summary.data as Record<string, number | string>[] | null)?.[0];
  if (summary.error || entries.error || !row) {
    return { ok: false, message: "No se pudo cargar el historial." };
  }

  const rows = entries.data ?? [];
  return {
    ok: true,
    summary: {
      stampsToday: Number(row.stamps_today),
      redeemsToday: Number(row.redeems_today),
      stampsTotal: Number(row.stamps_total),
      redeemsTotal: Number(row.redeems_total),
    },
    entries: rows.slice(0, ACTIVITY_LIMIT).map((entry) => ({
      id: entry.id,
      when: whenFormat.format(new Date(entry.created_at)),
      label:
        entry.type === "redeem"
          ? "Canje de premio"
          : `QR por ${entry.delta} ${entry.delta === 1 ? "sello" : "sellos"}`,
    })),
    truncated: rows.length > ACTIVITY_LIMIT,
  };
}
