"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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

type ConsumeRow = {
  status: string;
  business_id: string | null;
  current_stamps: number | null;
  stamps_target: number | null;
  stamps_added: number | null;
};

export function CardActions({ businessId, full }: { businessId: string; full: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "scanning" | "sending">("idle");
  const [result, setResult] = useState<QrResult | null>(null);
  const [elsewhere, setElsewhere] = useState(false);

  // El cleanup también limpia, para que no reaparezca al volver a la pantalla.
  useEffect(() => {
    if (result?.tone !== "success") return;

    const clear = () => {
      setResult((current) => (current === result ? null : current));
      setElsewhere(false);
    };
    const timeout = setTimeout(clear, 4000);

    return () => {
      clearTimeout(timeout);
      clear();
    };
  }, [result]);

  async function consume(value: string): Promise<QrResult> {
    if (!isQrToken(value)) return NOT_OUR_QR;

    try {
      const { data, error } = await createClient().rpc("consume_qr_token", {
        p_raw_token: value,
      });
      const row = (data as ConsumeRow[] | null)?.[0];

      if (error || !row) return NO_CONNECTION;
      if (row.status !== "ok") return qrError(row.status);

      // El local sale del token: puede no ser el de esta pantalla.
      const other = row.business_id !== businessId;
      setElsewhere(other);
      const added = `¡Sumaste ${stampsLabel(row.stamps_added ?? 1)}`;
      return {
        tone: "success",
        title: other ? `${added} en otro local!` : `${added}!`,
        detail: `Ahora tenés ${row.current_stamps} de ${row.stamps_target}.`,
      };
    } catch {
      return NO_CONNECTION;
    }
  }

  async function addStamp(value: string) {
    setStep("sending");
    setResult(null);
    setElsewhere(false);
    setResult(await consume(value));
    setStep("idle");
    router.refresh();
  }

  if (step === "scanning") {
    return <TokenReader onRead={addStamp} onCancel={() => setStep("idle")} />;
  }

  return (
    <div className="space-y-3">
      {result && <ResultBanner result={result} />}
      {elsewhere && (
        <Link href="/app" className="flex min-h-11 items-center justify-center underline">
          Ver todas mis tarjetas
        </Link>
      )}

      {full ? (
        <IssuedQr
          businessId={businessId}
          purpose="redeem"
          generateLabel="★ Canjear premio"
          consumedTitle="¡Premio canjeado!"
          onConsumed={() => {
            setResult({
              tone: "success",
              title: "¡Premio canjeado!",
              detail: "Arranca una tarjeta nueva.",
            });
            router.refresh();
          }}
        />
      ) : (
        <button
          type="button"
          onClick={() => setStep("scanning")}
          disabled={step === "sending"}
          className={primaryButton}
        >
          {step === "sending" ? "Sumando…" : "Escanear QR para sumar sello"}
        </button>
      )}
    </div>
  );
}
