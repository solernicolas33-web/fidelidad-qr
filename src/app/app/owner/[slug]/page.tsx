import { Suspense } from "react";

import { BusinessScreen } from "@/components/business-screen";
import { Loading } from "@/components/loading";
import { requireStaffAccess } from "@/lib/data/access";

export default function OwnerPage({ params }: PageProps<"/app/owner/[slug]">) {
  return (
    <Suspense fallback={<Loading />}>
      <OwnerView params={params} />
    </Suspense>
  );
}

async function OwnerView({ params }: Pick<PageProps<"/app/owner/[slug]">, "params">) {
  const { slug } = await params;
  const { business } = await requireStaffAccess(slug, ["owner"]);

  return (
    <BusinessScreen business={business} eyebrow="Panel de dueño">
      <p className="text-muted">Acá vas a configurar tu local: marca, sellos, premio y equipo.</p>
      <p className="mt-2 font-medium">Disponible próximamente.</p>
    </BusinessScreen>
  );
}
