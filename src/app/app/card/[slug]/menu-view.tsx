import type { Offer } from "@/lib/data/types";

import { OfferList } from "./offer-list";

export type MenuItem = { name: string; description?: string; price?: string };

/** Carta del local. `items` queda vacío hasta que el dueño pueda cargarla. */
export function MenuView({
  reward,
  offers,
  items = [],
}: {
  reward: string;
  offers: Offer[];
  items?: MenuItem[];
}) {
  return (
    <>
      <section className="rounded-3xl border border-line bg-surface-raised p-5">
        <h2 className="text-xl font-bold">Carta</h2>
        {items.length > 0 ? (
          <ul className="mt-3 divide-y divide-line">
            {items.map((item) => (
              <li key={item.name} className="flex justify-between gap-3 py-3">
                <span className="min-w-0 break-words">
                  <span className="block font-semibold">{item.name}</span>
                  {item.description && (
                    <span className="block text-sm text-muted">{item.description}</span>
                  )}
                </span>
                {item.price && <span className="font-semibold tabular-nums">{item.price}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted">
            El local todavía no cargó su carta. Preguntá en el mostrador.
          </p>
        )}
        <p className="mt-4 border-t border-dashed border-line pt-4">
          <span className="block text-sm text-muted">Con tu tarjeta completa</span>
          <span className="text-lg font-semibold break-words">{reward}</span>
        </p>
      </section>
      <OfferList offers={offers} />
    </>
  );
}
