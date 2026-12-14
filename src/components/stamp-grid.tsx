/** Los sellos como en una tarjeta de cartón: llenos y por llenar. */
export function StampGrid({ current, target }: { current: number; target: number }) {
  return (
    <ol aria-label={`${current} de ${target} sellos`} className="grid grid-cols-5 gap-3">
      {Array.from({ length: target }, (_, index) => {
        const filled = index < current;
        return (
          <li
            key={index}
            aria-hidden
            className={`flex aspect-square items-center justify-center rounded-full border-2 text-lg font-bold ${
              filled
                ? "-rotate-6 border-text/25 bg-brand text-on-brand"
                : "border-dashed border-line text-muted"
            }`}
          >
            {filled ? "✓" : index + 1}
          </li>
        );
      })}
    </ol>
  );
}
