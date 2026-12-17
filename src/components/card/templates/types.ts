import type { Business } from "@/lib/data/types";

/**
 * Lo que recibe cada plantilla de tarjeta. Es el mismo contrato que usan
 * `CardFront` y `CardBack` en `src/app/app/card/[slug]/card-faces.tsx`.
 */
export type CardFrontProps = {
  business: Business;
  /** Sellos acumulados en el ciclo actual. */
  current: number;
  /** Meta del ciclo de esta tarjeta (`cards.stamps_target`, no la del local). */
  target: number;
  /** Logo ya validado como propio del local, o `null`. */
  logoUrl: string | null;
};

export type CardBackProps = {
  business: Business;
  name: string | null;
  email: string | null;
  lastVisit: string | null;
  redeemed: number;
};

/** Una plantilla es un par de caras listas para pasarle a `<FlipCard front back />`. */
export type CardTemplate = {
  Front: (props: CardFrontProps) => React.JSX.Element;
  Back: (props: CardBackProps) => React.JSX.Element;
};
