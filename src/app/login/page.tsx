import type { Metadata } from "next";
import { Suspense } from "react";

import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { safeNextPath } from "@/lib/auth/next-path";

export const metadata: Metadata = { title: "Ingresar · Fidelidad QR" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between gap-10 px-6 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div>
        {/* Una tarjeta a medio sellar: lo que se consigue al entrar. */}
        <div aria-hidden className="mb-8 grid w-48 -rotate-3 grid-cols-5 gap-2 rounded-2xl bg-brand p-4">
          {Array.from({ length: 10 }, (_, i) => (
            <span
              key={i}
              className={`aspect-square rounded-full border-2 border-on-brand ${i < 7 ? "bg-on-brand" : ""}`}
            />
          ))}
        </div>
        <h1 className="text-4xl leading-tight font-bold tracking-tight">
          Tus sellos, siempre con vos.
        </h1>
        <p className="mt-3 text-lg text-muted">
          Juntá sellos en tus locales preferidos y canjeá premios desde el celular.
        </p>
      </div>

      <div>
        <Suspense fallback={<div className="min-h-14 rounded-xl bg-line" />}>
          <LoginActions searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function LoginActions({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next, error } = await searchParams;

  return (
    <>
      {error && (
        <p role="alert" className="mb-3 text-sm font-medium">
          ⚠ No se pudo completar el ingreso. Probá de nuevo.
        </p>
      )}
      <GoogleSignInButton next={safeNextPath(next)} />
    </>
  );
}
