import { BusinessLogo } from "@/components/business-logo";
import { StampGrid } from "@/components/stamp-grid";
import { isStoreAsset } from "@/lib/assets";
import type { Business } from "@/lib/data/types";
import { stampsLabel } from "@/lib/qr/messages";

const gradient =
  "bg-[linear-gradient(140deg,var(--brand)_30%,color-mix(in_oklab,var(--brand),var(--brand-shade)_40%))]";

// Vercel corre en UTC y los locales todavía no guardan su zona horaria.
const dateFormat = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
});

function Header({ business, caption }: { business: Business; caption: string }) {
  return (
    // El margen derecho deja lugar al botón de giro.
    <div className="flex items-center gap-[2.5cqw] pr-[11cqw]">
      <BusinessLogo business={business} className="size-[10cqw] text-[clamp(12px,4cqw,18px)]" />
      <div className="min-w-0">
        <p className="text-[clamp(9px,2.6cqw,12px)] leading-none tracking-widest uppercase">
          {caption}
        </p>
        <p className="line-clamp-1 text-[clamp(13px,4cqw,18px)] leading-tight font-bold break-words">
          {business.name}
        </p>
      </div>
    </div>
  );
}

export function CardFront({
  business,
  current,
  target,
}: {
  business: Business;
  current: number;
  target: number;
}) {
  const remaining = Math.max(0, target - current);
  const logo =
    business.logo_url && isStoreAsset(business.logo_url, business.id) ? business.logo_url : null;

  return (
    <div
      className={`flex h-full flex-col gap-[2cqw] rounded-3xl border border-text/15 p-[4cqw] text-[clamp(11px,3.4cqw,14px)] text-on-brand shadow-xl ring-1 ring-on-brand/30 ring-inset ${gradient}`}
    >
      <Header business={business} caption="Socio" />
      <h2 className="text-[clamp(13px,4.4cqw,20px)] leading-none font-bold tabular-nums">
        {current} de {stampsLabel(target)}
      </h2>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <StampGrid current={current} target={target} logoUrl={logo} />
      </div>
      <p role="status" className="text-center leading-tight font-semibold">
        {remaining === 0
          ? "¡Tarjeta completa! Lista para canjear"
          : `Te ${remaining === 1 ? "falta" : "faltan"} ${stampsLabel(remaining)} para tu premio`}
      </p>
      <p className="line-clamp-1 border-t border-dashed border-on-brand/40 pt-[1.5cqw] leading-tight break-words">
        <span className="text-[0.8em] tracking-widest uppercase">Premio </span>
        <span className="font-semibold">{business.reward_description}</span>
      </p>
    </div>
  );
}

export function CardBack({
  business,
  name,
  email,
  lastVisit,
  redeemed,
}: {
  business: Business;
  name: string | null;
  email: string | null;
  lastVisit: string | null;
  redeemed: number;
}) {
  const fields = [
    ["Nombre", name ?? "Sin nombre"],
    ["Email registrado", email ?? "Sin email"],
    ["Última visita", lastVisit ? dateFormat.format(new Date(lastVisit)) : "Primera visita"],
    ["Premios canjeados", String(redeemed)],
  ];

  return (
    <div className="flex h-full flex-col rounded-3xl border border-text/15 bg-surface-raised bg-[radial-gradient(color-mix(in_oklab,var(--brand)_22%,transparent)_1.5px,transparent_1.5px)] bg-size-[14px_14px] shadow-xl">
      <div className={`px-[4cqw] py-[3cqw] text-on-brand ${gradient}`}>
        <Header business={business} caption="Credencial" />
      </div>
      <dl className="grid min-h-0 flex-1 grid-cols-2 content-center gap-x-[3cqw] gap-y-[2cqw] p-[4cqw]">
        {fields.map(([label, value], index) => (
          <div
            key={label}
            className={`min-w-0 rounded-lg bg-surface-raised/90 px-[2cqw] py-[1cqw] ${index < 2 ? "col-span-2" : ""}`}
          >
            <dt className="text-[clamp(9px,2.5cqw,11px)] leading-tight tracking-wide text-muted uppercase">
              {label}
            </dt>
            <dd
              className={`truncate leading-tight font-semibold ${index === 0 ? "text-[clamp(14px,4.6cqw,20px)]" : "text-[clamp(11px,3.4cqw,14px)]"}`}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
