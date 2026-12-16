"use client";

import Image from "next/image";
import QRCode from "qrcode";
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";

import { ResultBanner } from "@/components/qr/result-banner";
import { primaryButton, secondaryButton } from "@/components/ui";
import { NO_CONNECTION, qrError, stampsLabel, type QrResult } from "@/lib/qr/messages";
import { QR_LIFETIME_MS } from "@/lib/qr/token";
import { createClient } from "@/lib/supabase/client";

type State =
  | { step: "idle" | "loading" | "expired" | "replaced" }
  | { step: "active"; token: string; image: string; deadline: number; stamps: number }
  | { step: "consumed"; stamps: number }
  | { step: "error"; result: QrResult };

function subscribeToConnection(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * Emite un QR de un solo uso, lo muestra con cuenta regresiva y consulta hasta
 * saber si se usó. El vencimiento real lo decide la base.
 */
export function IssuedQr({
  businessId,
  purpose,
  generateLabel,
  consumedTitle,
  stampsCount = 1,
  onConsumed,
}: {
  businessId: string;
  purpose: "stamp" | "redeem";
  generateLabel: string;
  consumedTitle: string | ((stamps: number) => string);
  /** Sellos que entrega el próximo QR. Solo aplica a `stamp`. */
  stampsCount?: number;
  onConsumed?: () => void;
}) {
  const [state, setState] = useState<State>({ step: "idle" });
  const [now, setNow] = useState(0);
  const online = useSyncExternalStore(
    subscribeToConnection,
    () => navigator.onLine,
    () => true,
  );

  async function generate() {
    setState({ step: "loading" });
    const stamps = stampsCount;
    // Se cuenta desde antes de pedirlo: nunca muestra más tiempo del que queda,
    // aunque el reloj del dispositivo esté mal.
    const deadline = Date.now() + QR_LIFETIME_MS;

    try {
      const { data, error } = await createClient().rpc("issue_qr_token", {
        p_business_id: businessId,
        p_purpose: purpose,
        ...(purpose === "stamp" && { p_stamps_count: stamps }),
      });
      const row = (data as { status: string; token: string | null }[] | null)?.[0];
      if (error || !row) return setState({ step: "error", result: NO_CONNECTION });
      if (row.status !== "ok" || !row.token) {
        return setState({ step: "error", result: qrError(row.status) });
      }

      const image = await QRCode.toDataURL(row.token, {
        width: 640,
        margin: 4,
        color: { dark: "#000000", light: "#ffffff" },
      });
      setNow(Date.now());
      setState({ step: "active", token: row.token, image, deadline, stamps });
    } catch {
      setState({ step: "error", result: NO_CONNECTION });
    }
  }

  const consumed = useEffectEvent((stamps: number) => {
    setState({ step: "consumed", stamps });
    onConsumed?.();
  });

  const token = state.step === "active" ? state.token : null;
  const deadline = state.step === "active" ? state.deadline : 0;
  const issuedStamps = state.step === "active" ? state.stamps : 1;

  useEffect(() => {
    if (!token) return;
    let active = true;
    let busy = false;
    let polledAt = 0;

    const check = async () => {
      const time = Date.now();
      setNow(time);
      const finished = time >= deadline;
      // Con la pantalla oculta no se consulta; al volver, se pone al día.
      if (busy || document.hidden || (!finished && time - polledAt < 2000)) return;

      busy = true;
      polledAt = time;
      const { data } = await createClient().rpc("qr_token_status", { p_raw_token: token });
      busy = false;
      if (!active) return;

      const status = (data as { status: string }[] | null)?.[0]?.status;
      if (status === "consumed") consumed(issuedStamps);
      else if (status === "revoked") setState({ step: "replaced" });
      else if (status === "expired" || finished) setState({ step: "expired" });
    };

    const interval = window.setInterval(check, 250);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [token, deadline, issuedStamps]);

  // La confirmación se oculta sola; el cleanup evita que reaparezca al volver.
  // Si mientras tanto se pidió otro QR, el estado ya es otro y no se toca.
  useEffect(() => {
    if (state.step !== "consumed") return;

    const clear = () => setState((current) => (current === state ? { step: "idle" } : current));
    const timeout = setTimeout(clear, 4000);

    return () => {
      clearTimeout(timeout);
      clear();
    };
  }, [state]);

  if (state.step === "active") {
    const seconds = Math.min(60, Math.max(0, Math.ceil((state.deadline - now) / 1000)));

    return (
      <div className="space-y-3">
        {purpose === "stamp" && (
          <p className="text-center text-2xl font-bold">QR por {stampsLabel(state.stamps)}</p>
        )}
        {online && seconds > 0 ? (
          <>
            {/* Siempre oscuro sobre blanco, sea cual sea la marca. */}
            <div className="mx-auto max-w-xs rounded-2xl bg-white p-2">
              <Image
                src={state.image}
                alt="Código QR para escanear"
                width={640}
                height={640}
                unoptimized
                className="h-auto w-full [image-rendering:pixelated]"
              />
            </div>
            <div
              role="timer"
              aria-label={`Vence en ${seconds} segundos`}
              className="flex items-center gap-3"
            >
              <span aria-hidden className="h-3 flex-1 overflow-hidden rounded-full bg-line">
                <span
                  className="block h-full bg-text transition-[width] duration-300 ease-linear motion-reduce:transition-none"
                  style={{ width: `${(seconds / 60) * 100}%` }}
                />
              </span>
              <span aria-hidden className="w-12 text-right text-2xl font-bold tabular-nums">
                {seconds}s
              </span>
            </div>
          </>
        ) : (
          <p role="status" className="rounded-2xl border-2 border-line p-6 text-center font-medium">
            {online ? "Comprobando…" : "⚠ Sin conexión. Volvé a generar el QR cuando vuelva."}
          </p>
        )}

        <button type="button" onClick={generate} className={`${secondaryButton} w-full`}>
          {purpose === "stamp" && stampsCount !== state.stamps
            ? `Generar otro por ${stampsLabel(stampsCount)}`
            : "Generar otro"}
        </button>
        {process.env.NODE_ENV !== "production" && (
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(state.token)}
            className="min-h-11 w-full text-sm underline"
          >
            Copiar token (solo desarrollo)
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {state.step === "consumed" && (
        <ResultBanner
          result={{
            tone: "success",
            title:
              typeof consumedTitle === "function" ? consumedTitle(state.stamps) : consumedTitle,
          }}
        />
      )}
      {state.step === "expired" && <ResultBanner result={qrError("expired")} />}
      {state.step === "replaced" && (
        <ResultBanner
          result={{
            tone: "error",
            title: "Se generó otro QR",
            detail: "Este dejó de valer porque pediste uno nuevo en otra pantalla.",
          }}
        />
      )}
      {state.step === "error" && <ResultBanner result={state.result} />}

      <button
        type="button"
        onClick={generate}
        disabled={state.step === "loading" || !online}
        className={primaryButton}
      >
        {state.step === "loading" ? "Generando…" : generateLabel}
      </button>
      {!online && <p className="text-center text-sm">⚠ Sin conexión.</p>}
    </div>
  );
}
