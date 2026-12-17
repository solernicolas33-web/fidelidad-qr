import Image from "next/image";

const icon = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  className: "size-3/5",
} as const;

function CupIcon() {
  return (
    <svg {...icon}>
      <path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V9Z" />
      <path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3" />
    </svg>
  );
}

function GiftIcon() {
  return (
    <svg {...icon}>
      <path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13" />
      <path d="M12 7C9 7 7.5 6 7.5 4.8S9.5 3 12 7c2.5-4 4.5-3.4 4.5-2.2S15 7 12 7Z" />
    </svg>
  );
}

/**
 * Casilleros de la tarjeta, para fondo de marca. Los completados llevan el logo
 * del local (o una taza) y el último, el regalo.
 */
export function StampGrid({
  current,
  target,
  logoUrl,
}: {
  current: number;
  target: number;
  logoUrl: string | null;
}) {
  // Columnas según la cantidad, para repartir en filas parejas; el tamaño se mide
  // contra el ancho de la tarjeta (`cqw`) y baja a medida que hay más filas.
  const cols = target <= 6 ? Math.max(1, target) : target <= 10 ? Math.ceil(target / 2) : 6;
  const rows = Math.ceil(target / cols);
  const size = rows === 1 ? 13.5 : rows === 2 ? 11 : 8;

  return (
    <ol
      aria-label={`${current} de ${target} sellos`}
      style={{
        gridTemplateColumns: `repeat(${cols}, ${size}cqw)`,
        gap: `${rows === 1 ? 2 : 1.6}cqw`,
      }}
      className="grid justify-center"
    >
      {Array.from({ length: target }, (_, index) => {
        const filled = index < current;
        const prize = index === target - 1;
        return (
          <li key={index} aria-hidden className="relative aspect-square">
            <span
              className={`absolute inset-0 flex items-center justify-center rounded-full border-2 border-dashed border-on-brand/50 text-[clamp(10px,3.4cqw,14px)] font-semibold ${prize ? "bg-on-brand/15" : ""}`}
            >
              {prize ? <GiftIcon /> : index + 1}
            </span>
            {/* Siempre presente: así el sello nuevo entra con transición. */}
            <span
              className={`absolute inset-0 flex items-center justify-center overflow-hidden rounded-full bg-on-brand text-brand shadow-md transition duration-500 ease-out motion-reduce:transition-none ${
                filled ? "-rotate-6 scale-100 opacity-100" : "scale-50 opacity-0"
              }`}
            >
              {prize ? (
                <GiftIcon />
              ) : logoUrl ? (
                <Image src={logoUrl} alt="" fill sizes="64px" className="object-cover" />
              ) : (
                <CupIcon />
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
