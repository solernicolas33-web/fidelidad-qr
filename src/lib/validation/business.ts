import { SLUG_PATTERN } from "./slug";

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SEGMENTS = ["all", "in_progress", "reward_ready"] as const;

// Los mismos límites que las restricciones de la base, con mensajes legibles.

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function integer(value: string, min: number, max: number) {
  if (!/^\d{1,6}$/.test(value)) return null;
  const number = Number(value);
  return number >= min && number <= max ? number : null;
}

export function parseBusiness(formData: FormData) {
  const name = text(formData, "name");
  const primary_color = text(formData, "primary_color");
  const stamps_required = integer(text(formData, "stamps_required"), 1, 50);
  const reward_description = text(formData, "reward_description");
  const stamp_cooldown_minutes = integer(text(formData, "stamp_cooldown_minutes"), 0, 10080);

  if (!name || name.length > 80) return { error: "El nombre va de 1 a 80 caracteres." };
  if (!HEX_COLOR.test(primary_color)) return { error: "El color tiene que ser como #AABBCC." };
  if (stamps_required === null) return { error: "Los sellos van de 1 a 50." };
  if (!reward_description || reward_description.length > 200) {
    return { error: "El premio va de 1 a 200 caracteres." };
  }
  if (stamp_cooldown_minutes === null) {
    return { error: "La espera va de 0 a 10080 minutos (una semana)." };
  }

  return {
    data: { name, primary_color, stamps_required, reward_description, stamp_cooldown_minutes },
  };
}

export function parseNewBusiness(formData: FormData) {
  const name = text(formData, "name");
  const slug = text(formData, "slug");
  const primary_color = text(formData, "primary_color");
  const stamps_required = integer(text(formData, "stamps_required"), 1, 50);
  const reward_description = text(formData, "reward_description");

  if (!name || name.length > 80) return { error: "El nombre va de 1 a 80 caracteres." };
  if (!SLUG_PATTERN.test(slug) || slug.length < 2 || slug.length > 60) {
    return {
      error: "La dirección va de 2 a 60 caracteres: minúsculas, números y guiones entre palabras.",
    };
  }
  if (!HEX_COLOR.test(primary_color)) return { error: "El color tiene que ser como #AABBCC." };
  if (stamps_required === null) return { error: "Los sellos van de 1 a 50." };
  if (!reward_description || reward_description.length > 200) {
    return { error: "El premio va de 1 a 200 caracteres." };
  }

  return { data: { name, slug, primary_color, stamps_required, reward_description } };
}

export function parseOffer(formData: FormData) {
  const title = text(formData, "title");
  const body = text(formData, "body").replace(/\r\n/g, "\n");
  const target_segment = SEGMENTS.find((segment) => segment === formData.get("target_segment"));

  if (!title || title.length > 80) return { error: "El título va de 1 a 80 caracteres." };
  if (!body || body.length > 500) return { error: "El mensaje va de 1 a 500 caracteres." };
  if (!target_segment) return { error: "Elegí a quién va dirigida." };

  return { data: { title, body, target_segment } };
}
