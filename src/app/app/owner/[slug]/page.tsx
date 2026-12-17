import { Suspense, type ReactNode } from "react";

import { BusinessScreen } from "@/components/business-screen";
import { Loading } from "@/components/loading";
import { getOwnerData } from "@/lib/data/access";

import { BusinessForm } from "./business-form";
import { ImageUpload } from "./image-upload";
import { JoinQr } from "./join-qr";
import { MenuEditor } from "./menu-editor";
import { Offers } from "./offers";
import { TeamList } from "./team-list";

export default function OwnerPage({ params }: PageProps<"/app/owner/[slug]">) {
  return (
    <Suspense fallback={<Loading />}>
      <OwnerView params={params} />
    </Suspense>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-6 first:border-t-0 first:pt-0">
      <h2 className="mb-4 text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

async function OwnerView({ params }: Pick<PageProps<"/app/owner/[slug]">, "params">) {
  const { slug } = await params;
  const { business, team, offers } = await getOwnerData(slug);

  return (
    <BusinessScreen business={business} eyebrow="Panel de dueño">
      <Section title="QR de alta">
        <JoinQr slug={business.slug} />
      </Section>
      <Section title="Tu local">
        <BusinessForm key={business.id} business={business} />
      </Section>
      <Section title="Imágenes">
        <div className="space-y-6">
          <ImageUpload businessId={business.id} kind="logo" currentUrl={business.logo_url} />
          <ImageUpload businessId={business.id} kind="banner" currentUrl={business.banner_url} />
        </div>
      </Section>
      <Section title="Carta / Menú">
        <MenuEditor
          businessId={business.id}
          menuUrl={business.menu_image_url}
          items={business.menu_items}
        />
      </Section>
      <Section title="Equipo">
        <TeamList businessId={business.id} team={team} />
      </Section>
      <Section title="Ofertas">
        <Offers businessId={business.id} offers={offers} />
      </Section>
    </BusinessScreen>
  );
}
