import "server-only";

import { notFound } from "next/navigation";

import { requireUserId } from "@/lib/auth/user";
import { createClient } from "@/lib/supabase/server";
import { SLUG_PATTERN } from "@/lib/validation/slug";

import type {
  Business,
  CustomerCard,
  Offer,
  StaffMembership,
  StaffRole,
  TeamMember,
} from "./types";

// RLS deja al personal ver filas de otras personas de su local (tarjetas, y al
// dueño las membresías): por eso cada consulta filtra además por el usuario.

const BUSINESS_COLUMNS = "id, slug, name, logo_url, primary_color";

export async function getHubData() {
  const userId = await requireUserId();
  const supabase = await createClient();

  const [profile, memberships, cards] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
    supabase
      .from("memberships")
      .select(`role, business:businesses(${BUSINESS_COLUMNS})`)
      .eq("user_id", userId)
      .in("role", ["owner", "staff"])
      .overrideTypes<StaffMembership[], { merge: false }>(),
    supabase
      .from("cards")
      .select(
        `id, current_stamps, stamps_target, business:businesses(${BUSINESS_COLUMNS}, reward_description)`,
      )
      .eq("customer_id", userId)
      .order("updated_at", { ascending: false })
      .overrideTypes<CustomerCard[], { merge: false }>(),
  ]);

  const error = profile.error ?? memberships.error ?? cards.error;
  if (error) throw new Error(`No se pudo cargar el inicio (${error.code}).`);

  return {
    fullName: (profile.data?.full_name as string | null | undefined) ?? null,
    memberships: (memberships.data ?? []).toSorted((a, b) =>
      a.business.name.localeCompare(b.business.name, "es"),
    ),
    cards: cards.data ?? [],
  };
}

async function findBusiness(slug: string) {
  if (!SLUG_PATTERN.test(slug)) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("businesses")
    .select(
      `${BUSINESS_COLUMNS}, banner_url, menu_image_url, menu_items, reward_description, stamps_required, stamp_cooldown_minutes`,
    )
    .eq("slug", slug)
    .maybeSingle<Business>();

  if (error) throw new Error(`No se pudo cargar el local (${error.code}).`);
  if (!data) notFound();

  return { supabase, business: data };
}

/** Local donde el usuario tiene alguno de los roles pedidos; si no, 404. */
export async function requireStaffAccess(slug: string, allowed: readonly StaffRole[]) {
  const userId = await requireUserId();
  const { supabase, business } = await findBusiness(slug);

  const { data, error } = await supabase
    .from("memberships")
    .select("role")
    .eq("business_id", business.id)
    .eq("user_id", userId)
    .maybeSingle<{ role: string }>();

  if (error) throw new Error(`No se pudo verificar el acceso (${error.code}).`);
  if (!data || !allowed.some((role) => role === data.role)) notFound();

  return { business };
}

/** Tarjeta propia del usuario en el local, con sus datos y ofertas; si no tiene, 404. */
export async function requireOwnCard(slug: string) {
  const userId = await requireUserId();
  const { supabase, business } = await findBusiness(slug);

  const { data: card, error } = await supabase
    .from("cards")
    .select("id, current_stamps, stamps_target, total_redeemed")
    .eq("business_id", business.id)
    .eq("customer_id", userId)
    .maybeSingle<{
      id: string;
      current_stamps: number;
      stamps_target: number;
      total_redeemed: number;
    }>();

  if (error) throw new Error(`No se pudo cargar la tarjeta (${error.code}).`);
  if (!card) notFound();

  // El personal ve todas las ofertas por RLS: acá se filtran como cliente.
  const segment = card.current_stamps >= card.stamps_target ? "reward_ready" : "in_progress";
  const [offers, profile, lastEntry, claims] = await Promise.all([
    supabase
      .from("offers")
      .select("id, title, body, target_segment, active")
      .eq("business_id", business.id)
      .eq("active", true)
      .in("target_segment", ["all", segment])
      .order("created_at", { ascending: false })
      .overrideTypes<Offer[], { merge: false }>(),
    supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
    // Por tarjeta: al personal RLS le muestra el historial de todo el local.
    supabase
      .from("ledger")
      .select("created_at")
      .eq("card_id", card.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<{ created_at: string }>(),
    supabase.auth.getClaims(),
  ]);

  if (offers.error) throw new Error(`No se pudieron cargar las ofertas (${offers.error.code}).`);
  const memberError = profile.error ?? lastEntry.error;
  if (memberError) throw new Error(`No se pudieron cargar tus datos (${memberError.code}).`);

  return {
    business,
    card,
    offers: offers.data ?? [],
    member: {
      name: (profile.data?.full_name as string | null | undefined) ?? null,
      email: claims.data?.claims.email ?? null,
      lastVisit: lastEntry.data?.created_at ?? null,
    },
  };
}

/** Datos del panel del dueño: local, equipo y ofertas. */
export async function getOwnerData(slug: string) {
  const { business } = await requireStaffAccess(slug, ["owner"]);
  const supabase = await createClient();

  const [team, offers] = await Promise.all([
    supabase.rpc("list_team", { p_business_id: business.id }),
    supabase
      .from("offers")
      .select("id, title, body, target_segment, active")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .overrideTypes<Offer[], { merge: false }>(),
  ]);

  const error = team.error ?? offers.error;
  if (error) throw new Error(`No se pudo cargar el panel (${error.code}).`);

  return { business, team: (team.data ?? []) as TeamMember[], offers: offers.data ?? [] };
}
