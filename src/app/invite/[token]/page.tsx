import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { BusinessScreen } from "@/components/business-screen";
import { Loading } from "@/components/loading";
import type { BusinessSummary } from "@/lib/data/types";
import { INVITE_PROBLEMS, isInviteToken } from "@/lib/invites";
import { createClient } from "@/lib/supabase/server";

import { AcceptButton } from "./accept-button";

export const metadata: Metadata = {
  title: "Invitación · Fidelidad QR",
  robots: { index: false, follow: false },
};

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <Suspense fallback={<Loading label="Revisando la invitación…" />}>
      <InviteView params={params} />
    </Suspense>
  );
}

type Preview = Omit<BusinessSummary, "id"> & { status: string; business_id: string };

function Problem({ status }: { status: string }) {
  const { title, detail } = INVITE_PROBLEMS[status] ?? INVITE_PROBLEMS.invalid;

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 py-16">
      <h1 className="text-2xl font-bold">⚠ {title}</h1>
      <p className="mt-2 text-muted">{detail}</p>
      <Link href="/app" className="mt-6 inline-flex min-h-11 items-center font-semibold underline">
        Ir al inicio
      </Link>
    </main>
  );
}

/** Abrir el enlace no cambia nada: la invitación se acepta con el botón. */
async function InviteView({ params }: Pick<PageProps<"/invite/[token]">, "params">) {
  const { token } = await params;
  if (!isInviteToken(token)) return <Problem status="invalid" />;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);

  const { data, error } = await supabase.rpc("staff_invite_preview", { p_raw_token: token });
  const row = (data as Preview[] | null)?.[0];
  if (error || !row) throw new Error(`No se pudo revisar la invitación (${error?.code}).`);

  if (row.status === "already_staff") redirect(`/app/staff/${row.slug}`);
  if (row.status !== "ok" && row.status !== "already_owner") {
    return <Problem status={row.status} />;
  }

  const business = { ...row, id: row.business_id };

  return (
    <BusinessScreen business={business} eyebrow="Invitación al equipo">
      {row.status === "ok" ? (
        <>
          <p className="mb-5 text-lg">
            Te invitaron a trabajar en <strong className="break-words">{row.name}</strong>. Vas a
            poder dar sellos y validar canjes.
          </p>
          <AcceptButton token={token} />
        </>
      ) : (
        <>
          <p className="text-lg">
            Ya sos dueño de este local. El enlace sigue disponible para la persona que quieras
            sumar.
          </p>
          <Link
            href={`/app/owner/${row.slug}`}
            className="mt-4 inline-flex min-h-11 items-center font-semibold underline"
          >
            Volver al panel
          </Link>
        </>
      )}
    </BusinessScreen>
  );
}
