import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Loading } from "@/components/loading";
import { requireUserId } from "@/lib/auth/user";

import { NewBusinessForm } from "./new-business-form";

export const metadata: Metadata = { title: "Crear local · Fidelidad QR" };

export default function NewBusinessPage() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <Link href="/app" className="-ml-2 inline-flex min-h-11 items-center px-2 font-medium">
        ‹ Inicio
      </Link>
      <h1 className="mt-2 mb-6 text-3xl font-bold tracking-tight">Crear local</h1>
      <Suspense fallback={<Loading />}>
        <SignedInForm />
      </Suspense>
    </main>
  );
}

async function SignedInForm() {
  await requireUserId();
  return <NewBusinessForm />;
}
