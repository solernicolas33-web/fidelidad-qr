/**
 * PLANTILLA DE MUESTRA: cafetería.
 *
 * Cómo clonarla para otro local:
 *  1. Copiá este archivo (por ejemplo `panaderia.tsx`) y renombrá las exportaciones.
 *  2. Cambiá solo el estilo: fondos, tipografía, adornos. Los datos vienen de
 *     `types.ts`; no leas nada más de la base desde acá.
 *  3. Usá `--brand`, `--brand-shade` y `text-on-brand`: así el color del local
 *     sigue mandando y el contraste queda resuelto por el tema.
 *  4. Dimensioná en `cqw`/`clamp()`: la cara vive dentro de un `@container` con
 *     proporción 1.586/1, y un tamaño fijo en px se corta a 360 px de ancho.
 *  5. Respetá lo que ya resuelve `FlipCard`: el botón de giro ocupa la esquina
 *     superior derecha (dejá ~11cqw libres) y la cara no debe ser interactiva.
 *
 * Para usarla, en la página: `<FlipCard front={<CafeteriaFront … />} back={<CafeteriaBack … />} />`.
 * Hoy no está conectada: la tarjeta real sigue usando `card-faces.tsx`.
 */
import { BusinessLogo } from "@/components/business-logo";
import { StampGrid } from "@/components/stamp-grid";
import { stampsLabel } from "@/lib/qr/messages";

import type { CardBackProps, CardFrontProps, CardTemplate } from "./types";

// Papel crema con granos de café muy tenues, como fondo del reverso.
const paper =
  "bg-[#faf3e6] bg-[radial-gradient(color-mix(in_oklab,var(--brand)_14%,transparent)_1.5px,transparent_1.5px)] bg-size-[16px_16px]";

function CafeteriaFront({ business, current, target, logoUrl }: CardFrontProps) {
  const remaining = Math.max(0, target - current);

  return (
    <div className="flex h-full flex-col rounded-3xl border border-black/10 bg-[linear-gradient(160deg,var(--brand)_35%,var(--brand-shade))] p-[4cqw] text-on-brand shadow-xl">
      <div className="flex items-center gap-[2.5cqw] pr-[11cqw]">
        <BusinessLogo business={business} className="size-[10cqw] text-[clamp(12px,4cqw,18px)]" />
        <p className="line-clamp-1 font-serif text-[clamp(15px,5cqw,22px)] leading-tight font-bold italic">
          {business.name}
        </p>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <StampGrid current={current} target={target} logoUrl={logoUrl} />
      </div>
      <p role="status" className="text-center font-serif text-[clamp(11px,3.4cqw,14px)] italic">
        {remaining === 0
          ? "¡Tu café de regalo te espera!"
          : `${stampsLabel(remaining)} más y el próximo va por la casa`}
      </p>
    </div>
  );
}

function CafeteriaBack({ business, name, lastVisit, redeemed }: CardBackProps) {
  return (
    <div className={`flex h-full flex-col justify-between rounded-3xl border border-black/10 p-[4cqw] text-[#3b2a1e] shadow-xl ${paper}`}>
      <p className="font-serif text-[clamp(14px,4.6cqw,20px)] leading-tight font-bold">
        {name ?? "Cliente de la casa"}
      </p>
      <dl className="grid grid-cols-2 gap-[3cqw] text-[clamp(11px,3.4cqw,14px)]">
        <div>
          <dt className="text-[0.8em] tracking-wide uppercase opacity-70">Última visita</dt>
          <dd className="font-semibold">{lastVisit ? "Registrada" : "Primera vez"}</dd>
        </div>
        <div>
          <dt className="text-[0.8em] tracking-wide uppercase opacity-70">Cafés de regalo</dt>
          <dd className="font-semibold">{redeemed}</dd>
        </div>
      </dl>
      <p className="border-t border-dashed border-[#3b2a1e]/40 pt-[1.5cqw] text-[clamp(10px,3cqw,12px)] opacity-80">
        {business.name} · Gracias por elegirnos
      </p>
    </div>
  );
}

export const cafeteriaTemplate: CardTemplate = { Front: CafeteriaFront, Back: CafeteriaBack };
