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
    <div className="flex items-center gap-3 pr-10">
      <BusinessLogo business={business} />
      <div className="min-w-0">
        <p className="text-xs tracking-widest uppercase">{caption}</p>
        <p className="line-clamp-2 leading-tight font-bold break-words">{business.name}</p>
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
      className={`flex h-full flex-col rounded-3xl border border-text/15 p-5 text-on-brand shadow-xl ring-1 ring-on-brand/30 ring-inset ${gradient}`}
    >
      <Header business={business} caption="Socio" />
      <h2 className="mt-5 mb-3 text-2xl font-bold tabular-nums">
        {current} de {stampsLabel(target)}
      </h2>
      <StampGrid current={current} target={target} logoUrl={logo} />
      <p role="status" className="mt-4 text-center font-semibold">
        {remaining === 0
          ? "¡Tarjeta completa! Lista para canjear"
          : `Te ${remaining === 1 ? "falta" : "faltan"} ${stampsLabel(remaining)} para tu premio`}
      </p>
      <p className="mt-auto border-t border-dashed border-on-brand/40 pt-3">
        <span className="block text-xs tracking-widest uppercase">Premio</span>
        <span className="text-lg font-semibold break-words">{business.reward_description}</span>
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
      <div className={`p-5 text-on-brand ${gradient}`}>
        <Header business={business} caption="Credencial" />
      </div>
      <dl className="flex flex-1 flex-col justify-center gap-3 p-5">
        {fields.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-surface-raised/90 px-3 py-1">
            <dt className="text-xs tracking-wide text-muted uppercase">{label}</dt>
            <dd className="font-semibold wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
