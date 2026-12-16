"use client";

import { useEffect, useState } from "react";

import { IssuedQr } from "@/components/qr/issued-qr";
import { ResultBanner } from "@/components/qr/result-banner";
import { TokenReader } from "@/components/qr/token-reader";
import { primaryButton } from "@/components/ui";
import { NO_CONNECTION, NOT_OUR_QR, qrError, type QrResult } from "@/lib/qr/messages";
import { isQrToken } from "@/lib/qr/token";
import { createClient } from "@/lib/supabase/client";

const MODES = [
  { id: "stamp", label: "Dar sello" },
  { id: "redeem", label: "Validar canje" },
] as const;

export function StaffConsole({ businessId, reward }: { businessId: string; reward: string }) {
  const [mode, setMode] = useState<(typeof MODES)[number]["id"]>("stamp");
  const [stampDone, setStampDone] = useState(false);
  const [stampKey, setStampKey] = useState(0);

  // La confirmación vive dentro de IssuedQr: cambiar su key lo devuelve al estado inicial.
  // El cleanup también reinicia, para que no reaparezca al volver a la pantalla.
  useEffect(() => {
    if (!stampDone) return;

    const reset = () => {
      setStampDone(false);
      setStampKey((key) => key + 1);
    };
    const timeout = setTimeout(reset, 4000);

    return () => {
      clearTimeout(timeout);
      reset();
    };
  }, [stampDone]);

  return (
    <>
      <div
        role="group"
        aria-label="Modo"
        className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-line p-1"
      >
        {MODES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
            className={`min-h-12 rounded-xl font-bold ${mode === id ? "bg-surface-raised shadow" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "stamp" ? (
        <IssuedQr
          key={stampKey}
          businessId={businessId}
          purpose="stamp"
          generateLabel="Generar QR de sello"
          consumedTitle="¡Sello entregado!"
          onConsumed={() => setStampDone(true)}
        />
      ) : (
        <RedeemValidator businessId={businessId} reward={reward} />
      )}
    </>
  );
}

function RedeemValidator({ businessId, reward }: { businessId: string; reward: string }) {
  const [step, setStep] = useState<"idle" | "scanning" | "sending">("idle");
  const [result, setResult] = useState<QrResult | null>(null);

  useEffect(() => {
    if (result?.tone !== "success") return;

    const clear = () => setResult((current) => (current === result ? null : current));
    const timeout = setTimeout(clear, 4000);

    return () => {
      clearTimeout(timeout);
      clear();
    };
  }, [result]);

  async function validate(value: string): Promise<QrResult> {
    if (!isQrToken(value)) return NOT_OUR_QR;

    try {
      const { data, error } = await createClient().rpc("redeem_qr_token", {
        p_business_id: businessId,
        p_raw_token: value,
      });
      const status = (data as { status: string }[] | null)?.[0]?.status;

      if (error || !status) return NO_CONNECTION;
      if (status !== "ok") return qrError(status);
      return { tone: "success", title: "Canje validado", detail: `Entregá: ${reward}` };
    } catch {
      return NO_CONNECTION;
    }
  }

  async function redeem(value: string) {
    setStep("sending");
    setResult(null);
    setResult(await validate(value));
    setStep("idle");
  }

  if (step === "scanning") {
    return <TokenReader onRead={redeem} onCancel={() => setStep("idle")} />;
  }

  return (
    <div className="space-y-3">
      {result && <ResultBanner result={result} />}
      <button
        type="button"
        onClick={() => setStep("scanning")}
        disabled={step === "sending"}
        className={primaryButton}
      >
        {step === "sending" ? "Validando…" : "Escanear QR de canje"}
      </button>
    </div>
  );
}
