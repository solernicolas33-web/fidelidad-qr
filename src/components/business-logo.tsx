import Image from "next/image";

import { brandStyle } from "@/lib/theme";
import type { BusinessSummary } from "@/lib/data/types";

/** Solo se optimizan imágenes del Storage propio, en la carpeta de ese local. */
function isStoreAsset(url: string, businessId: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  return url.startsWith(`${base}/storage/v1/object/public/store-assets/${businessId}/`);
}

export function BusinessLogo({ business }: { business: BusinessSummary }) {
  return (
    <span
      aria-hidden
      style={brandStyle(business.primary_color)}
      className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-brand text-lg font-bold text-on-brand"
    >
      {business.logo_url && isStoreAsset(business.logo_url, business.id) ? (
        <Image src={business.logo_url} alt="" fill sizes="48px" className="object-cover" />
      ) : (
        business.name.trim().charAt(0).toUpperCase()
      )}
    </span>
  );
}
