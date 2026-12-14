"use client";

export default function AppError({ retry }: { error: Error; retry: () => void }) {
  return (
    <main role="alert" className="mx-auto w-full max-w-md flex-1 px-5 py-16">
      <h1 className="text-2xl font-bold">No pudimos cargar esta pantalla</h1>
      <p className="mt-2 text-muted">Revisá tu conexión y probá de nuevo.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-6 min-h-12 w-full rounded-xl bg-text px-4 font-semibold text-surface"
      >
        Reintentar
      </button>
    </main>
  );
}
