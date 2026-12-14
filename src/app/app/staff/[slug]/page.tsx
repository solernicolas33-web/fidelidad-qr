import { Suspense } from "react";

import { BusinessScreen } from "@/components/business-screen";
import { Loading } from "@/components/loading";
import { requireStaffAccess } from "@/lib/data/access";

export default function StaffPage({ params }: PageProps<"/app/staff/[slug]">) {
  return (
    <Suspense fallback={<Loading />}>
      <StaffView params={params} />
    </Suspense>
  );
}

async function StaffView({ params }: Pick<PageProps<"/app/staff/[slug]">, "params">) {
  const { slug } = await params;
  const { business } = await requireStaffAccess(slug, ["owner", "staff"]);

  return (
    <BusinessScreen business={business} eyebrow="Mostrador">
      <p className="text-muted">Acá vas a generar el QR de sello y validar canjes.</p>
      <p className="mt-2 font-medium">Disponible próximamente.</p>
    </BusinessScreen>
  );
}
