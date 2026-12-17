import { Suspense } from "react";

import { BusinessScreen } from "@/components/business-screen";
import { Loading } from "@/components/loading";
import { requireOwnCard } from "@/lib/data/access";

import { CardActions } from "./card-actions";
import { CardBack, CardFront } from "./card-faces";
import { CardTabs } from "./card-tabs";
import { FlipCard } from "./flip-card";
import { MenuView } from "./menu-view";
import { OfferList } from "./offer-list";

export default function CardPage({ params }: PageProps<"/app/card/[slug]">) {
  return (
    <Suspense fallback={<Loading />}>
      <CardView params={params} />
    </Suspense>
  );
}

async function CardView({ params }: Pick<PageProps<"/app/card/[slug]">, "params">) {
  const { slug } = await params;
  const { business, card, offers, member } = await requireOwnCard(slug);
  const full = card.current_stamps >= card.stamps_target;

  return (
    <BusinessScreen business={business} eyebrow="Tu tarjeta" bannerUrl={business.banner_url}>
      <CardTabs
        card={
          <>
            <FlipCard
              front={
                <CardFront
                  business={business}
                  current={card.current_stamps}
                  target={card.stamps_target}
                />
              }
              back={<CardBack business={business} {...member} redeemed={card.total_redeemed} />}
            />
            <div className="mt-6">
              <CardActions businessId={business.id} full={full} />
            </div>
            <OfferList offers={offers} />
          </>
        }
        menu={
          <MenuView
            businessId={business.id}
            reward={business.reward_description}
            offers={offers}
            menuUrl={business.menu_image_url}
            items={business.menu_items}
          />
        }
      />
    </BusinessScreen>
  );
}
