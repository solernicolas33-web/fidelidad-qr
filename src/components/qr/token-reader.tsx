"use client";

import { useState } from "react";

import { QrScanner } from "@/components/qr/qr-scanner";
import { field, secondaryButton } from "@/components/ui";

const ALLOW_MANUAL = process.env.NODE_ENV !== "production";

/** Lee un código con la cámara; en desarrollo también se puede pegar. */
export function TokenReader({
  onRead,
  onCancel,
}: {
  onRead: (value: string) => void;
  onCancel: () => void;
}) {
  const [manual, setManual] = useState("");

  return (
    <div className="space-y-3">
      <QrScanner onDetect={onRead} />

      {ALLOW_MANUAL && (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (manual.trim()) onRead(manual.trim());
          }}
        >
          <input
            value={manual}
            onChange={(event) => setManual(event.target.value)}
            aria-label="Token (solo desarrollo)"
            placeholder="Pegar token (solo desarrollo)"
            autoComplete="off"
            className={field}
          />
          <button type="submit" className={secondaryButton}>
            Usar
          </button>
        </form>
      )}

      <button type="button" onClick={onCancel} className={`${secondaryButton} w-full`}>
        Cancelar
      </button>
    </div>
  );
}
