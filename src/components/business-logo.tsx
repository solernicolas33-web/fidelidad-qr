import Image from "next/image";

import { isStoreAsset } from "@/lib/assets";
import { brandStyle } from "@/lib/theme";
import type { BusinessSummary } from "@/lib/data/types";

export function BusinessLogo({
  business,
  className = "size-12 text-lg",
}: {
  business: BusinessSummary;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      style={brandStyle(business.primary_color)}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-brand font-bold text-on-brand ${className}`}
    >
      {business.logo_url && isStoreAsset(business.logo_url, business.id) ? (
        <Image src={business.logo_url} alt="" fill sizes="48px" className="object-cover" />
      ) : (
        business.name.trim().charAt(0).toUpperCase()
      )}
    </span>
  );
}
