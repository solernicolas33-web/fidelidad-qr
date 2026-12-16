import { brandStyle, surfaceContrast, textContrast } from "@/lib/theme";

/** Cómo se va a ver la tarjeta del local con el color elegido. */
export function BrandPreview({
  color,
  name,
  stamps,
  reward,
}: {
  color: string;
  name: string;
  stamps: string;
  reward: string;
}) {
  return (
    <>
      <div style={brandStyle(color)} className="overflow-hidden rounded-2xl border border-line">
        <div className="bg-brand p-4 text-on-brand">
          <p className="text-xs">Vista previa</p>
          <p className="text-xl font-bold break-words">{name || "Nombre del local"}</p>
        </div>
        <div className="bg-surface-raised p-4">
          <p aria-hidden className="mb-2 flex gap-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className={`size-7 rounded-full border-2 ${i < 3 ? "border-text/25 bg-brand" : "border-dashed border-line"}`}
              />
            ))}
          </p>
          <p className="text-sm break-words">
            {stamps || "?"} sellos = {reward || "premio"}
          </p>
        </div>
      </div>
      <p className="text-sm text-muted">
        ✓ Texto sobre tu color: contraste {textContrast(color).toFixed(1)}:1.
        {surfaceContrast(color) < 1.5 &&
          " ⚠ Es muy claro: los sellos se van a distinguir poco del fondo."}
      </p>
    </>
  );
}
