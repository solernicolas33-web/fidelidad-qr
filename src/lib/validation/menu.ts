import type { MenuItem } from "@/lib/data/types";

// Los mismos límites que `private.valid_menu_items` en la base.
export const MAX_MENU_ITEMS = 40;

function values(formData: FormData, key: string) {
  return formData.getAll(key).map((value) => (typeof value === "string" ? value.trim() : ""));
}

/** Filas del formulario (tres campos paralelos por fila); las vacías se descartan. */
export function parseMenuItems(formData: FormData): { data: MenuItem[] } | { error: string } {
  const names = values(formData, "name");
  const prices = values(formData, "price");
  const descriptions = values(formData, "description");
  const items: MenuItem[] = [];

  for (const [index, name] of names.entries()) {
    const price = prices[index] ?? "";
    const description = descriptions[index] ?? "";
    if (!name && !price && !description) continue;

    if (!name || name.length > 80) return { error: "Cada ítem necesita un nombre de hasta 80 caracteres." };
    if (price.length > 20) return { error: "El precio puede tener hasta 20 caracteres." };
    if (description.length > 200) return { error: "La nota puede tener hasta 200 caracteres." };

    items.push({
      name,
      ...(price && { price }),
      ...(description && { description }),
    });
  }

  if (items.length > MAX_MENU_ITEMS) return { error: `Hasta ${MAX_MENU_ITEMS} ítems.` };
  return { data: items };
}
