"use client";

import { startTransition, useActionState, useState } from "react";

import { BrandPreview } from "@/components/brand-preview";
import { FormStatus, guard, type FormState } from "@/components/form-status";
import { field, primaryButton } from "@/components/ui";
import type { Business } from "@/lib/data/types";
import { brandStyle } from "@/lib/theme";
import { HEX_COLOR } from "@/lib/validation/business";

import { updateBusiness } from "./actions";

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
      <BrandPreview
        color={color}
        name={values.name}
        stamps={values.stamps_required}
        reward={values.reward_description}
      />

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
