import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ContextLink } from "@/components/context-link";
import { Loading } from "@/components/loading";
import { SignOutButton } from "@/components/sign-out-button";
import { primaryButton } from "@/components/ui";
import { getHubData } from "@/lib/data/access";

export const metadata: Metadata = { title: "Inicio · Fidelidad QR" };

export default function HubPage() {
  return (
    <Suspense fallback={<Loading label="Cargando tu inicio…" />}>
      <Hub />
    </Suspense>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted uppercase">{title}</h2>
      <ul className="space-y-3">{children}</ul>
    </section>
  );
}

async function Hub() {
  const { fullName, memberships, cards } = await getHubData();
  const owned = memberships.filter((m) => m.role === "owner");
  const firstName = fullName?.split(" ")[0];
  const isEmpty = memberships.length === 0 && cards.length === 0;

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <header className="flex items-start justify-between gap-3">
        <h1 className="min-w-0 text-3xl font-bold tracking-tight break-words">
          {firstName ? `Hola, ${firstName}` : "Hola"}
        </h1>
        <SignOutButton />
      </header>

      {isEmpty && (
        <section className="mt-10 rounded-3xl border-2 border-dashed border-line p-6">
          <h2 className="text-xl font-bold">¡Te damos la bienvenida!</h2>
          <p className="mt-2 text-muted">Todavía no tenés tarjetas ni locales asociados.</p>
          <p className="mt-4">
            Para empezar tu primera tarjeta, pedí en el local su QR de alta o de sello.
          </p>
          <p className="mt-2 text-sm text-muted">
            ¿Trabajás en un local? Pedile al dueño un enlace de invitación.
          </p>
          <Link href="/app/new-business" className={`${primaryButton} mt-5`}>
            Crear mi local
          </Link>
        </section>
      )}

      {cards.length > 0 && (
        <Section title="Mis tarjetas">
          {cards.map((card) => (
            <li key={card.id}>
              <ContextLink
                href={`/app/card/${card.business.slug}`}
                business={card.business}
                title={card.business.name}
                detail={
                  card.current_stamps >= card.stamps_target
                    ? "★ Premio listo para canjear"
                    : `${card.current_stamps} de ${card.stamps_target} sellos`
                }
              />
            </li>
          ))}
        </Section>
      )}

      {memberships.length > 0 && (
        <Section title="Mostrador">
          {memberships.map(({ business }) => (
            <li key={business.id}>
              <ContextLink
                href={`/app/staff/${business.slug}`}
                business={business}
                title={business.name}
                detail="Dar sellos y validar canjes"
              />
            </li>
          ))}
        </Section>
      )}

      {owned.length > 0 && (
        <Section title="Administración">
          {owned.map(({ business }) => (
            <li key={business.id}>
              <ContextLink
                href={`/app/owner/${business.slug}`}
                business={business}
                title={business.name}
                detail="Panel de dueño"
              />
            </li>
          ))}
        </Section>
      )}

      {!isEmpty && (
        <Link
          href="/app/new-business"
          className="mt-8 inline-flex min-h-11 items-center font-medium text-muted underline"
        >
          + Crear nuevo local
        </Link>
      )}
    </main>
  );
}
