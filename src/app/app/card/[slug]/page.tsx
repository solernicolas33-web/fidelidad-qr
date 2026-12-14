import { Suspense } from "react";

import { BusinessScreen } from "@/components/business-screen";
import { Loading } from "@/components/loading";
import { StampGrid } from "@/components/stamp-grid";
import { requireOwnCard } from "@/lib/data/access";

import { CardActions } from "./card-actions";

export default function CardPage({ params }: PageProps<"/app/card/[slug]">) {
  return (
    <Suspense fallback={<Loading />}>
      <CardView params={params} />
    </Suspense>
  );
}

async function CardView({ params }: Pick<PageProps<"/app/card/[slug]">, "params">) {
  const { slug } = await params;
  const { business, card, offers } = await requireOwnCard(slug);
  const full = card.current_stamps >= card.stamps_target;

  return (
    <BusinessScreen business={business} eyebrow="Tu tarjeta" bannerUrl={business.banner_url}>
      <section className="rounded-3xl border border-line bg-surface-raised p-5 shadow-lg">
        <div className="mb-4 flex items-baseline justify-between gap-2">
          <h2 className="text-2xl font-bold">
            {card.current_stamps} de {card.stamps_target} sellos
          </h2>
          {card.total_redeemed > 0 && (
            <span className="text-sm text-muted">Canjes: {card.total_redeemed}</span>
          )}
        </div>
        <StampGrid current={card.current_stamps} target={card.stamps_target} />
        <p className="mt-5 border-t border-dashed border-line pt-4">
          <span className="block text-sm text-muted">{full ? "★ ¡Premio ganado!" : "Premio"}</span>
          <span className="text-lg font-semibold break-words">{business.reward_description}</span>
        </p>
      </section>

      <div className="mt-6">
        <CardActions businessId={business.id} full={full} />
      </div>

      {offers.length > 0 && (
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
      )}
    </BusinessScreen>
  );
}
