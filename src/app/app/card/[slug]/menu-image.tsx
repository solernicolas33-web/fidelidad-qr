"use client";

import Image from "next/image";
import { useRef } from "react";

/** Imagen de la carta: al tocarla se abre ampliada, a pantalla completa. */
export function MenuImage({ src }: { src: string }) {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        aria-label="Ampliar la carta"
        className="mt-3 block w-full overflow-hidden rounded-xl border border-line"
      >
        <Image src={src} alt="Carta del local" width={0} height={0} sizes="100vw" unoptimized className="h-auto w-full" />
      </button>
      <dialog
        ref={dialog}
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
        className="m-auto max-h-dvh max-w-dvw bg-transparent p-0 backdrop:bg-black/80"
      >
        <div className="relative max-h-dvh overflow-auto">
          <Image src={src} alt="Carta del local, ampliada" width={0} height={0} sizes="100vw" unoptimized className="mx-auto h-auto w-full max-w-3xl" />
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="fixed top-3 right-3 flex size-11 items-center justify-center rounded-full bg-brand text-xl text-on-brand"
          >
            <span className="sr-only">Cerrar</span>
            <span aria-hidden>✕</span>
          </button>
        </div>
      </dialog>
    </>
  );
}
