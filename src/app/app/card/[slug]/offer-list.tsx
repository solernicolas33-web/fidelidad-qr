import type { Offer } from "@/lib/data/types";

export function OfferList({ offers }: { offers: Offer[] }) {
  if (offers.length === 0) return null;

  return (
    <section className="mt-8">
      <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted uppercase">Ofertas</h2>
      <ul className="space-y-3">
        {offers.map((offer) => (
          <li key={offer.id} className="border-l-4 border-brand pl-3">
            <p className="font-semibold break-words">{offer.title}</p>
            <p className="break-words whitespace-pre-line text-muted">{offer.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
