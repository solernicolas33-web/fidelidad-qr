import { Suspense } from "react";

import { BusinessScreen } from "@/components/business-screen";
import { Loading } from "@/components/loading";
import { requireOwnCard } from "@/lib/data/access";

export default function CardPage({ params }: PageProps<"/app/card/[slug]">) {
  return (
    <Suspense fallback={<Loading />}>
      <CardView params={params} />
    </Suspense>
  );
}

async function CardView({ params }: Pick<PageProps<"/app/card/[slug]">, "params">) {
  const { slug } = await params;
  const { business, card } = await requireOwnCard(slug);

  return (
    <BusinessScreen business={business} eyebrow="Tu tarjeta">
      <p className="text-3xl font-bold">
        {card.current_stamps} de {card.stamps_target} sellos
      </p>
      <p className="mt-2 text-muted">Premio: {business.reward_description}</p>
      <p className="mt-6 font-medium">El escáner y el canje van a estar disponibles próximamente.</p>
    </BusinessScreen>
  );
}
