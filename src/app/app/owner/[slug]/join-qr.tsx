"use client";

import Image from "next/image";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

import { secondaryButton } from "@/components/ui";

/** QR fijo para el mostrador: crea la tarjeta, no da sellos. */
export function JoinQr({ slug }: { slug: string }) {
  const [join, setJoin] = useState<{ url: string; image: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const url = `${window.location.origin}/join/${slug}`;
    QRCode.toDataURL(url, {
      width: 1024,
      margin: 4,
      color: { dark: "#000000", light: "#ffffff" },
    }).then((image) => setJoin({ url, image }));
  }, [slug]);

  if (!join) return <p role="status">Preparando el QR…</p>;

  return (
    <div className="space-y-3">
      <div className="mx-auto max-w-56 rounded-2xl bg-white p-2">
        <Image
          src={join.image}
          alt="QR de alta del local"
          width={1024}
          height={1024}
          unoptimized
          className="h-auto w-full"
        />
      </div>
      <p className="text-center text-sm break-all text-muted">{join.url}</p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={secondaryButton}
          onClick={() =>
            navigator.clipboard?.writeText(join.url).then(() => setCopied(true))
          }
        >
          {copied ? "✓ Copiado" : "Copiar enlace"}
        </button>
        <a href={join.image} download={`alta-${slug}.png`} className={secondaryButton}>
          Descargar
        </a>
      </div>
    </div>
  );
}
