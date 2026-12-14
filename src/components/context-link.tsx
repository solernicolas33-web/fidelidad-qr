import Link from "next/link";

import { BusinessLogo } from "@/components/business-logo";
import type { BusinessSummary } from "@/lib/data/types";
import { brandStyle } from "@/lib/theme";

/** Fila que lleva a una vista de un local, identificada con su marca. */
export function ContextLink({
  href,
  business,
  title,
  detail,
}: {
  href: string;
  business: BusinessSummary;
  title: string;
  detail: string;
}) {
  return (
    <Link
      href={href}
      style={brandStyle(business.primary_color)}
      className="flex min-h-16 items-center gap-3 overflow-hidden rounded-2xl border border-line bg-surface-raised pr-4 transition-transform active:scale-[0.99] motion-reduce:transition-none"
    >
      <span aria-hidden className="w-2 self-stretch bg-brand" />
      <span className="py-3">
        <BusinessLogo business={business} />
      </span>
      <span className="min-w-0 flex-1 py-3">
        <span className="block truncate font-semibold">{title}</span>
        <span className="block text-sm text-muted">{detail}</span>
      </span>
      <span aria-hidden className="text-xl text-muted">
        ›
      </span>
    </Link>
  );
}
