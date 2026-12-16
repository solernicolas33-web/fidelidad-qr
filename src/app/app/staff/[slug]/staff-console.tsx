"use client";

import { useEffect, useState } from "react";

import { IssuedQr } from "@/components/qr/issued-qr";
import { ResultBanner } from "@/components/qr/result-banner";
import { TokenReader } from "@/components/qr/token-reader";
import { primaryButton } from "@/components/ui";
import {
  NO_CONNECTION,
  NOT_OUR_QR,
  qrError,
  stampsLabel,
  type QrResult,
} from "@/lib/qr/messages";
import { isQrToken } from "@/lib/qr/token";
import { createClient } from "@/lib/supabase/client";

const MODES = [
  { id: "stamp", label: "Dar sello" },
  { id: "redeem", label: "Validar canje" },
] as const;

export function StaffConsole({ businessId, reward }: { businessId: string; reward: string }) {
  const [mode, setMode] = useState<(typeof MODES)[number]["id"]>("stamp");
  const [stamps, setStamps] = useState(1);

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
        <>
          <StampsPicker value={stamps} onChange={setStamps} />
          <IssuedQr
            businessId={businessId}
            purpose="stamp"
            stampsCount={stamps}
            generateLabel={`Generar QR por ${stampsLabel(stamps)}`}
            consumedTitle={(count) =>
              `¡${stampsLabel(count)} ${count === 1 ? "entregado" : "entregados"}!`
            }
            // El próximo cliente arranca en 1, para no regalar sellos sin querer.
            onConsumed={() => setStamps(1)}
          />
        </>
      ) : (
        <RedeemValidator businessId={businessId} reward={reward} />
      )}
    </>
  );
}

const MAX_STAMPS = 10;
const QUICK_STAMPS = [1, 2, 3, 5];
const pickerButton =
  "flex min-h-11 items-center justify-center rounded-xl border-2 bg-surface-raised text-lg font-bold disabled:opacity-40";

function StampsPicker({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <fieldset className="mb-4 space-y-2">
      <legend className="mb-2 font-semibold">Cantidad de sellos</legend>
      <div className="grid grid-cols-4 gap-2">
        {QUICK_STAMPS.map((count) => (
          <button
            key={count}
            type="button"
            aria-pressed={value === count}
            onClick={() => onChange(count)}
            className={`${pickerButton} ${value === count ? "border-text" : "border-line text-muted"}`}
          >
            {count}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Un sello menos"
          onClick={() => onChange(value - 1)}
          disabled={value <= 1}
          className={`${pickerButton} w-14 border-line`}
        >
          −
        </button>
        <output aria-live="polite" className="flex-1 text-center text-lg font-bold tabular-nums">
          {stampsLabel(value)}
        </output>
        <button
          type="button"
          aria-label="Un sello más"
          onClick={() => onChange(value + 1)}
          disabled={value >= MAX_STAMPS}
          className={`${pickerButton} w-14 border-line`}
        >
          +
        </button>
      </div>
    </fieldset>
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
