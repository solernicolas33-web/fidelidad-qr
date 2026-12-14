"use client";

import { startTransition, useActionState, useState } from "react";

import { field, primaryButton } from "@/components/ui";
import type { Business } from "@/lib/data/types";
import { brandStyle, surfaceContrast, textContrast } from "@/lib/theme";
import { HEX_COLOR } from "@/lib/validation/business";

import { updateBusiness, type FormState } from "./actions";
import { FormStatus, guard } from "./form-status";

export function BusinessForm({ business }: { business: Business }) {
  const [values, setValues] = useState({
    name: business.name,
    primary_color: business.primary_color,
    stamps_required: String(business.stamps_required),
    reward_description: business.reward_description,
    stamp_cooldown_minutes: String(business.stamp_cooldown_minutes),
  });
  const [state, dispatch, pending] = useActionState(
    (previous: FormState, formData: FormData) =>
      guard(() => updateBusiness(business.id, previous, formData)),
    null,
  );

  const bind = (key: keyof typeof values) => ({
    name: key,
    value: values[key],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [key]: event.target.value })),
  });
  const validColor = HEX_COLOR.test(values.primary_color);
  const color = validColor ? values.primary_color : business.primary_color;

  return (
    <form
      className="space-y-4"
      // Sin `action`: React vaciaría el formulario al terminar.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => dispatch(formData));
      }}
    >
      <div style={brandStyle(color)} className="overflow-hidden rounded-2xl border border-line">
        <div className="bg-brand p-4 text-on-brand">
          <p className="text-xs">Vista previa</p>
          <p className="text-xl font-bold break-words">{values.name || "Nombre del local"}</p>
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
            {values.stamps_required || "?"} sellos = {values.reward_description || "premio"}
          </p>
        </div>
      </div>
      <p className="text-sm text-muted">
        ✓ Texto sobre tu color: contraste {textContrast(color).toFixed(1)}:1.
        {surfaceContrast(color) < 1.5 &&
          " ⚠ Es muy claro: los sellos se van a distinguir poco del fondo."}
      </p>

      <label className="block">
        <span className="mb-1 block font-medium">Nombre</span>
        <input {...bind("name")} required maxLength={80} className={field} />
      </label>

      <fieldset>
        <legend className="mb-1 font-medium">Color principal</legend>
        <div className="flex gap-2">
          <input
            type="color"
            aria-label="Selector de color"
            value={color.toLowerCase()}
            onChange={bind("primary_color").onChange}
            className="h-11 w-16 shrink-0 rounded-xl border border-line bg-surface-raised p-1"
          />
          <input
            {...bind("primary_color")}
            aria-label="Color en hexadecimal"
            required
            pattern="#[0-9a-fA-F]{6}"
            maxLength={7}
            className={field}
          />
        </div>
      </fieldset>

      <label className="block">
        <span className="mb-1 block font-medium">Sellos para el premio</span>
        <input {...bind("stamps_required")} type="number" min={1} max={50} required className={field} />
        <span className="mt-1 block text-sm text-muted">
          Las tarjetas empezadas conservan su meta hasta canjear.
        </span>
      </label>

      <label className="block">
        <span className="mb-1 block font-medium">Premio</span>
        <input {...bind("reward_description")} required maxLength={200} className={field} />
      </label>

      <label className="block">
        <span className="mb-1 block font-medium">Minutos de espera entre sellos</span>
        <input
          {...bind("stamp_cooldown_minutes")}
          type="number"
          min={0}
          max={10080}
          required
          className={field}
        />
        <span className="mt-1 block text-sm text-muted">0 = sin límite.</span>
      </label>

      <FormStatus state={state} />
      <button type="submit" disabled={pending} style={brandStyle(color)} className={primaryButton}>
        {pending ? "Guardando…" : "Guardar cambios"}
      </button>
    </form>
  );
}
