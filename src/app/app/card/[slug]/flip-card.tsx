"use client";

import { useState, type ReactNode } from "react";

const face = "[grid-area:1/1] min-w-0 overflow-hidden rounded-3xl backface-hidden";

/** Tarjeta que se da vuelta. Las dos caras ocupan la misma celda: mide lo que la más alta. */
export function FlipCard({ front, back }: { front: ReactNode; back: ReactNode }) {
  const [flipped, setFlipped] = useState(false);

  return (
    <div className="relative perspective-distant">
      <div
        className={`grid transform-3d transition-transform duration-700 ease-in-out motion-reduce:transition-none ${flipped ? "rotate-y-180" : ""}`}
      >
        <div inert={flipped} className={face}>
          {front}
        </div>
        <div inert={!flipped} className={`${face} rotate-y-180`}>
          {back}
        </div>
      </div>
      {/* Fuera de las caras: no gira y conserva el foco. */}
      <button
        type="button"
        onClick={() => setFlipped((value) => !value)}
        aria-label={flipped ? "Ver frente" : "Ver reverso"}
        className="absolute top-4 right-3 flex size-11 items-center justify-center rounded-full border border-on-brand/40 bg-brand text-xl text-on-brand"
      >
        <span aria-hidden>{flipped ? "↺" : "↻"}</span>
      </button>
    </div>
  );
}
