"use client";

import Image from "next/image";
import { startTransition, useActionState, useState } from "react";

import { FormStatus, guard, type FormState } from "@/components/form-status";
import { field, primaryButton, secondaryButton } from "@/components/ui";
import { isStoreAsset } from "@/lib/assets";
import type { MenuItem } from "@/lib/data/types";
import { MAX_IMAGE_BYTES } from "@/lib/images/inspect";
import { MAX_MENU_ITEMS } from "@/lib/validation/menu";

import { removeMenuFile, saveMenuItems, uploadMenuFile } from "./actions";

const TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"];

export function MenuEditor({
  businessId,
  menuUrl,
  items,
}: {
  businessId: string;
  menuUrl: string | null;
  items: MenuItem[];
}) {
  return (
    <div className="space-y-8">
      <p className="text-muted">
        Subí tu carta, cargá ítems rápidos o las dos cosas. Los clientes lo ven en la pestaña Carta.
      </p>
      <FileSection businessId={businessId} menuUrl={menuUrl} />
      <ItemsSection businessId={businessId} items={items} />
    </div>
  );
}

function FileSection({ businessId, menuUrl }: { businessId: string; menuUrl: string | null }) {
  const [preview, setPreview] = useState<{ url: string; pdf: boolean; name: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [uploaded, upload, uploading] = useActionState(
    async (previous: FormState, formData: FormData) => {
      const result = await guard(() => uploadMenuFile(businessId, previous, formData));
      if (result?.ok) setPreview(null);
      return result;
    },
    null,
  );
  const [removed, remove, removing] = useActionState(
    () => guard(() => removeMenuFile(businessId)),
    null,
  );

  function choose(file: File | undefined) {
    if (preview) URL.revokeObjectURL(preview.url);
    const error = !file
      ? null
      : !TYPES.includes(file.type)
        ? "Solo PNG, JPEG, WebP o PDF."
        : file.size > MAX_IMAGE_BYTES
          ? "El archivo no puede pesar más de 2 MB."
          : null;
    setProblem(error);
    setPreview(
      file && !error
        ? { url: URL.createObjectURL(file), pdf: file.type === "application/pdf", name: file.name }
        : null,
    );
  }

  const current = menuUrl && isStoreAsset(menuUrl, businessId) ? menuUrl : null;
  const currentIsPdf = current?.toLowerCase().endsWith(".pdf") ?? false;
  const shown = preview ?? (current ? { url: current, pdf: currentIsPdf, name: "Carta actual" } : null);

  return (
    <form action={upload} className="space-y-3">
      <h3 className="font-semibold">Imagen o PDF de la carta</h3>
      <div className="overflow-hidden rounded-2xl border border-dashed border-line bg-surface-raised">
        {!shown ? (
          <span className="flex min-h-24 items-center justify-center text-sm text-muted">
            Sin carta cargada
          </span>
        ) : shown.pdf ? (
          <a
            href={shown.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-24 items-center justify-center gap-2 p-4 font-semibold underline"
          >
            <span aria-hidden>📄</span> {shown.name} (abrir PDF)
          </a>
        ) : (
          <Image
            src={shown.url}
            alt="Vista previa de la carta"
            width={0}
            height={0}
            sizes="100vw"
            unoptimized
            className="max-h-80 w-full object-contain"
          />
        )}
      </div>
      <input
        type="file"
        name="file"
        required
        accept={TYPES.join(",")}
        aria-label="Elegir carta"
        onChange={(event) => choose(event.target.files?.[0])}
        className={field}
      />
      {problem && (
        <p role="alert" className="text-sm font-medium">
          ⚠ {problem}
        </p>
      )}
      <FormStatus state={uploaded ?? removed} />
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={uploading || !preview}
          className={`${secondaryButton} flex-1`}
        >
          {uploading ? "Subiendo…" : "Subir carta"}
        </button>
        {current && !preview && (
          <button
            type="button"
            disabled={removing}
            onClick={() => startTransition(() => remove())}
            className={secondaryButton}
          >
            {removing ? "Quitando…" : "Quitar carta"}
          </button>
        )}
      </div>
    </form>
  );
}

type Row = MenuItem & { key: number };

function ItemsSection({ businessId, items }: { businessId: string; items: MenuItem[] }) {
  const [rows, setRows] = useState<Row[]>(() => items.map((item, key) => ({ ...item, key })));
  const [nextKey, setNextKey] = useState(items.length);
  const [state, save, saving] = useActionState(
    (previous: FormState, formData: FormData) =>
      guard(() => saveMenuItems(businessId, previous, formData)),
    null,
  );

  function add() {
    setRows((current) => [...current, { key: nextKey, name: "" }]);
    setNextKey(nextKey + 1);
  }

  return (
    <form
      className="space-y-3"
      // Sin `action`: React vaciaría el formulario también si hay un error.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => save(formData));
      }}
    >
      <h3 className="font-semibold">Ítems rápidos</h3>
      {rows.length === 0 && <p className="text-sm text-muted">Todavía no hay ítems.</p>}
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.key} className="space-y-2 rounded-2xl border border-line p-3">
            <div className="flex gap-2">
              <input
                name="name"
                defaultValue={row.name}
                maxLength={80}
                placeholder="Nombre"
                aria-label="Nombre del ítem"
                className={field}
              />
              <input
                name="price"
                defaultValue={row.price}
                maxLength={20}
                placeholder="Precio"
                aria-label="Precio"
                className={`${field} max-w-28`}
              />
            </div>
            <input
              name="description"
              defaultValue={row.description}
              maxLength={200}
              placeholder="Nota o promo (opcional)"
              aria-label="Nota o promo"
              className={field}
            />
            <button
              type="button"
              onClick={() => setRows((current) => current.filter((r) => r.key !== row.key))}
              className="min-h-11 text-sm font-semibold underline"
            >
              Eliminar ítem
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={add}
        disabled={rows.length >= MAX_MENU_ITEMS}
        className={`${secondaryButton} w-full`}
      >
        + Agregar ítem
      </button>
      <FormStatus state={state} />
      <button type="submit" disabled={saving} className={primaryButton}>
        {saving ? "Guardando…" : "Guardar ítems"}
      </button>
    </form>
  );
}
