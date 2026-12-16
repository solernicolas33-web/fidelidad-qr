"use client";

import { startTransition, useActionState, useState } from "react";

import { BrandPreview } from "@/components/brand-preview";
import { FormStatus, guard, type FormState } from "@/components/form-status";
import { field, primaryButton } from "@/components/ui";
import { brandStyle } from "@/lib/theme";
import { HEX_COLOR } from "@/lib/validation/business";
import { slugify } from "@/lib/validation/slug";

import { createBusiness } from "./actions";

const DEFAULT_COLOR = "#1F2937";

export function NewBusinessForm() {
  const [values, setValues] = useState({
    name: "",
    primary_color: DEFAULT_COLOR,
    stamps_required: "10",
    reward_description: "",
  });
  // Mientras sea `null`, la dirección se sugiere a partir del nombre.
  const [customSlug, setCustomSlug] = useState<string | null>(null);
  const slug = customSlug ?? slugify(values.name);
  const [state, dispatch, pending] = useActionState(
    (previous: FormState, formData: FormData) => guard(() => createBusiness(previous, formData)),
    null,
  );

  const bind = (key: keyof typeof values) => ({
    name: key,
    value: values[key],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [key]: event.target.value })),
  });
  const color = HEX_COLOR.test(values.primary_color) ? values.primary_color : DEFAULT_COLOR;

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
      <label className="block">
        <span className="mb-1 block font-medium">Nombre del local</span>
        <input {...bind("name")} required maxLength={80} className={field} />
      </label>

      <label className="block">
        <span className="mb-1 block font-medium">Dirección del local</span>
        <input
          name="slug"
          value={slug}
          onChange={(event) => setCustomSlug(event.target.value.toLowerCase())}
          required
          minLength={2}
          maxLength={60}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={field}
        />
        <span className="mt-1 block text-sm break-all text-muted">
          /join/{slug || "tu-local"} · No se puede cambiar después.
        </span>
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
      </label>

      <label className="block">
        <span className="mb-1 block font-medium">Premio</span>
        <input
          {...bind("reward_description")}
          required
          maxLength={200}
          placeholder="Un café gratis"
          className={field}
        />
      </label>

      <BrandPreview
        color={color}
        name={values.name}
        stamps={values.stamps_required}
        reward={values.reward_description}
      />

      <FormStatus state={state} />
      <button type="submit" disabled={pending} style={brandStyle(color)} className={primaryButton}>
        {pending ? "Creando…" : "Crear local"}
      </button>
    </form>
  );
}
