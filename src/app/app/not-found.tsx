import Link from "next/link";

export default function AppNotFound() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 py-16">
      <h1 className="text-2xl font-bold">No encontramos esta pantalla</h1>
      <p className="mt-2 text-muted">No existe o no tenés acceso con esta cuenta.</p>
      <Link href="/app" className="mt-6 inline-flex min-h-11 items-center font-semibold underline">
        Volver al inicio
      </Link>
    </main>
  );
}
