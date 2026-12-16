"use client";

import { startTransition, useActionState, useRef } from "react";

import { FormStatus, guard, type FormState } from "@/components/form-status";
import { field, secondaryButton } from "@/components/ui";
import type { Offer, OfferSegment } from "@/lib/data/types";

import { createOffer, setOfferActive } from "./actions";

const SEGMENT_LABELS: Record<OfferSegment, string> = {
  all: "Todos los clientes",
  in_progress: "Con la tarjeta en curso",
  reward_ready: "Con un premio para canjear",
};

export function Offers({ businessId, offers }: { businessId: string; offers: Offer[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [created, create, creating] = useActionState(
    async (previous: FormState, formData: FormData) => {
      const result = await guard(() => createOffer(businessId, previous, formData));
      if (result?.ok) formRef.current?.reset();
      return result;
    },
    null,
  );
  const [toggled, toggle, toggling] = useActionState(
    (_previous: FormState, offer: Offer) =>
      guard(() => setOfferActive(businessId, offer.id, !offer.active)),
    null,
  );

  return (
    <div className="space-y-4">
      <form
        ref={formRef}
        className="space-y-3"
        // Sin `action`: React vaciaría el formulario también si hay un error.
        onSubmit={(event) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          startTransition(() => create(formData));
        }}
      >
        <input name="title" required maxLength={80} placeholder="Título" aria-label="Título" className={field} />
        <textarea
          name="body"
          required
          maxLength={500}
          rows={3}
          placeholder="Mensaje"
          aria-label="Mensaje"
          className={field}
        />
        <label className="block">
          <span className="mb-1 block text-sm">¿Para quién?</span>
          <select name="target_segment" className={field}>
            {Object.entries(SEGMENT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <FormStatus state={created} />
        <button type="submit" disabled={creating} className={`${secondaryButton} w-full`}>
          {creating ? "Publicando…" : "Publicar oferta"}
        </button>
      </form>

      <FormStatus state={toggled} />
      {offers.length === 0 ? (
        <p className="text-sm text-muted">Todavía no creaste ofertas.</p>
      ) : (
        <ul className="space-y-3">
          {offers.map((offer) => (
            <li key={offer.id} className="rounded-2xl border border-line bg-surface-raised p-3">
              <p className="font-semibold break-words">{offer.title}</p>
              <p className="text-sm break-words whitespace-pre-line text-muted">{offer.body}</p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-sm">
                  {offer.active ? "● Activa" : "○ Pausada"} · {SEGMENT_LABELS[offer.target_segment]}
                </span>
                <button
                  type="button"
                  disabled={toggling}
                  onClick={() => startTransition(() => toggle(offer))}
                  className={secondaryButton}
                >
                  {offer.active ? "Pausar" : "Activar"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
