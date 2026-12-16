"use client";

import { useEffect, useState, useTransition } from "react";

import { secondaryButton } from "@/components/ui";

import { createStaffInvite } from "./actions";

type Invite = { url: string; expiresAt: number };

function remaining(milliseconds: number) {
  const minutes = Math.ceil(milliseconds / 60_000);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** El token llega una sola vez: el enlace vive solo en esta pantalla. */
export function InviteLink({ businessId }: { businessId: string }) {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [now, setNow] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!invite) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [invite]);

  function generate() {
    setProblem(null);
    setCopied(null);
    startTransition(async () => {
      try {
        const result = await createStaffInvite(businessId);
        if (!result.ok) return setProblem(result.message);

        setNow(Date.now());
        setInvite({
          url: `${window.location.origin}/invite/${result.token}`,
          expiresAt: Date.parse(result.expiresAt),
        });
      } catch {
        setProblem("No se pudo generar el enlace. Revisá tu conexión.");
      }
    });
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-3">
      {invite && (
        <div className="space-y-2 rounded-2xl border border-line bg-surface-raised p-3">
          {now < invite.expiresAt ? (
            <>
              <p className="text-sm break-all select-all">{invite.url}</p>
              <p className="text-sm text-muted">
                Vence en {remaining(invite.expiresAt - now)} (
                {new Date(invite.expiresAt).toLocaleString("es", {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
                ). Sirve para una sola persona.
              </p>
              <button type="button" onClick={() => copy(invite.url)} className={`${secondaryButton} w-full`}>
                {copied ? "✓ Copiado" : "Copiar enlace"}
              </button>
              {copied === false && (
                <p role="alert" className="text-sm font-medium">
                  ⚠ No se pudo copiar. Seleccioná el enlace a mano.
                </p>
              )}
            </>
          ) : (
            <p role="status" className="text-sm font-medium">
              ⚠ Este enlace venció.
            </p>
          )}
        </div>
      )}

      {problem && (
        <p role="alert" className="text-sm font-medium">
          ⚠ {problem}
        </p>
      )}

      <button type="button" onClick={generate} disabled={pending} className={`${secondaryButton} w-full`}>
        {pending ? "Generando…" : "Generar enlace de invitación (24h)"}
      </button>
      <p className="text-sm text-muted">
        Generar uno nuevo anula el anterior. Compartilo solo con quien vaya a trabajar en el local.
      </p>
    </div>
  );
}
