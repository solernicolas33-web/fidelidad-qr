export function Loading({ label = "Cargando…" }: { label?: string }) {
  return (
    <div role="status" className="mx-auto w-full max-w-md px-5 py-6">
      <span className="sr-only">{label}</span>
      <div aria-hidden className="animate-pulse space-y-3 motion-reduce:animate-none">
        <div className="h-8 w-2/3 rounded-lg bg-line" />
        <div className="h-20 rounded-2xl bg-line" />
        <div className="h-20 rounded-2xl bg-line" />
      </div>
    </div>
  );
}
