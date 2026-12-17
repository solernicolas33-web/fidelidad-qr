import { isStoreAsset } from "@/lib/assets";
import type { MenuItem, Offer } from "@/lib/data/types";

import { MenuImage } from "./menu-image";
import { OfferList } from "./offer-list";

/** Carta del local: archivo (imagen o PDF) y/o ítems; si no hay nada, el premio y las ofertas. */
export function MenuView({
  businessId,
  reward,
  offers,
  menuUrl,
  items,
}: {
  businessId: string;
  reward: string;
  offers: Offer[];
  menuUrl: string | null;
  items: MenuItem[];
}) {
  const file = menuUrl && isStoreAsset(menuUrl, businessId) ? menuUrl : null;
  const isPdf = file?.toLowerCase().endsWith(".pdf") ?? false;

  return (
    <>
      <section className="rounded-3xl border border-line bg-surface-raised p-5">
        <h2 className="text-xl font-bold">Carta</h2>

        {file &&
          (isPdf ? (
            <a
              href={file}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 flex min-h-14 items-center justify-center gap-2 rounded-xl border border-text/20 bg-brand px-4 text-lg font-bold text-on-brand"
            >
              <span aria-hidden>📄</span> Ver carta en PDF
            </a>
          ) : (
            <MenuImage src={file} />
          ))}

        {items.length > 0 && (
          <ul className="mt-3 divide-y divide-line">
            {items.map((item, index) => (
              <li key={index} className="flex justify-between gap-3 border-l-4 border-brand py-3 pl-3">
                <span className="min-w-0 break-words">
                  <span className="block font-semibold">{item.name}</span>
                  {item.description && (
                    <span className="block text-sm text-muted">{item.description}</span>
                  )}
                </span>
                {item.price && (
                  <span className="shrink-0 font-bold text-brand tabular-nums">{item.price}</span>
                )}
              </li>
            ))}
          </ul>
        )}

        {!file && items.length === 0 && (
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
