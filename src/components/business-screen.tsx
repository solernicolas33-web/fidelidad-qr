import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { BusinessLogo } from "@/components/business-logo";
import { isStoreAsset } from "@/lib/assets";
import type { BusinessSummary } from "@/lib/data/types";
import { brandStyle } from "@/lib/theme";

/** Contenedor de una pantalla de un local: aplica su marca desde el servidor. */
export function BusinessScreen({
  business,
  eyebrow,
  bannerUrl,
  children,
}: {
  business: BusinessSummary;
  eyebrow: string;
  bannerUrl?: string | null;
  children: ReactNode;
}) {
  return (
    <div style={brandStyle(business.primary_color)} className="flex flex-1 flex-col">
      <header className="border-b border-line bg-brand text-on-brand">
        {bannerUrl && isStoreAsset(bannerUrl, business.id) && (
          <div className="relative mx-auto aspect-[3/1] w-full max-w-md">
            <Image
              src={bannerUrl}
              alt=""
              fill
              sizes="(max-width: 448px) 100vw, 448px"
              // Es lo primero que se ve: sin carga diferida.
              loading="eager"
              className="object-cover"
            />
          </div>
        )}
        <div className="mx-auto w-full max-w-md px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-5">
          <Link href="/app" className="-ml-2 inline-flex min-h-11 items-center px-2 font-medium">
            ‹ Inicio
          </Link>
          <div className="mt-2 flex items-center gap-3">
            <BusinessLogo business={business} />
            <div className="min-w-0">
              <p className="text-sm">{eyebrow}</p>
              <h1 className="text-2xl font-bold break-words">{business.name}</h1>
            </div>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-5 py-6">{children}</main>
    </div>
  );
}
