"use client";

import Image from "next/image";
import { useActionState, useState } from "react";

import { FormStatus, guard, type FormState } from "@/components/form-status";
import { field, secondaryButton } from "@/components/ui";
import { isStoreAsset } from "@/lib/assets";
import { MAX_IMAGE_BYTES } from "@/lib/images/inspect";

import { uploadImage } from "./actions";

const TYPES = ["image/png", "image/jpeg", "image/webp"];

export function ImageUpload({
  businessId,
  kind,
  currentUrl,
}: {
  businessId: string;
  kind: "logo" | "banner";
  currentUrl: string | null;
}) {
  const label = kind === "logo" ? "Logo (cuadrado)" : "Banner (3 a 1)";
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [state, action, pending] = useActionState(
    async (previous: FormState, formData: FormData) => {
      const result = await guard(() => uploadImage(businessId, kind, previous, formData));
      setPreview(null);
      return result;
    },
    null,
  );

  function choose(file: File | undefined) {
    if (preview) URL.revokeObjectURL(preview);
    const error = !file
      ? null
      : !TYPES.includes(file.type)
        ? "Solo PNG, JPEG o WebP."
        : file.size > MAX_IMAGE_BYTES
          ? "La imagen no puede pesar más de 2 MB."
          : null;
    setProblem(error);
    setPreview(file && !error ? URL.createObjectURL(file) : null);
  }

  const shown =
    preview ?? (currentUrl && isStoreAsset(currentUrl, businessId) ? currentUrl : null);

  return (
    <form action={action} className="space-y-2">
      <p className="font-medium">{label}</p>
      <div
        className={`relative overflow-hidden rounded-2xl border border-dashed border-line bg-surface-raised ${
          kind === "logo" ? "size-24" : "aspect-[3/1] w-full"
        }`}
      >
        {shown ? (
          <Image src={shown} alt={`${label} actual`} fill unoptimized className="object-cover" />
        ) : (
          <span className="flex size-full items-center justify-center text-sm text-muted">
            Sin imagen
          </span>
        )}
      </div>
      <input
        type="file"
        name="image"
        required
        accept={TYPES.join(",")}
        aria-label={`Elegir ${kind}`}
        onChange={(event) => choose(event.target.files?.[0])}
        className={field}
      />
      {problem && (
        <p role="alert" className="text-sm font-medium">
          ⚠ {problem}
        </p>
      )}
      <FormStatus state={state} />
      <button type="submit" disabled={pending || !preview} className={`${secondaryButton} w-full`}>
        {pending ? "Subiendo…" : `Subir ${kind}`}
      </button>
    </form>
  );
}
