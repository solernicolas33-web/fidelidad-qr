"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

type Detect = (video: HTMLVideoElement) => Promise<string | null>;

type NativeDetector = new (options: { formats: string[] }) => {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
};

async function createJsQrDetector(): Promise<Detect> {
  const { default: jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true })!;

  return async (video) => {
    // Con 640 px alcanza para leer y es liviano en teléfonos modestos.
    const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);

    return jsQR(data, width, height)?.data ?? null;
  };
}

/** `BarcodeDetector` nativo si sirve; si no (iOS, escritorio), `jsqr`. */
async function createDetector(): Promise<Detect> {
  const Native = (window as { BarcodeDetector?: NativeDetector }).BarcodeDetector;
  if (!Native) return createJsQrDetector();

  let fallback: Detect | null = null;
  try {
    const detector = new Native({ formats: ["qr_code"] });
    return async (video) => {
      if (fallback) return fallback(video);
      try {
        return (await detector.detect(video))[0]?.rawValue ?? null;
      } catch {
        // Algunos navegadores exponen la API pero no la implementan.
        fallback = await createJsQrDetector();
        return null;
      }
    };
  } catch {
    return createJsQrDetector();
  }
}

function cameraError(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") {
    return "No diste permiso para usar la cámara. Habilitalo en los ajustes del navegador para este sitio.";
  }
  if (name === "NotFoundError") return "No encontramos una cámara en este dispositivo.";
  return "No pudimos abrir la cámara. Cerrá otras apps que la estén usando y probá de nuevo.";
}

/** Abre la cámara trasera y avisa una sola vez con el primer QR leído. */
export function QrScanner({ onDetect }: { onDetect: (value: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const detected = useEffectEvent(onDetect);

  useEffect(() => {
    let done = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;

    const stop = () => {
      done = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("La cámara solo funciona con una conexión segura (HTTPS).");
        return;
      }

      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      const video = videoRef.current;
      if (done || !video) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }

      stream = media;
      video.srcObject = media;
      await video.play();
      const detect = await createDetector();

      const tick = async () => {
        if (done) return;
        const value = video.readyState >= 2 ? await detect(video).catch(() => null) : null;
        if (done) return;
        if (value) {
          stop();
          detected(value);
          return;
        }
        timer = window.setTimeout(tick, 150);
      };
      await tick();
    }

    start().catch((reason) => {
      if (!done) setError(cameraError(reason));
    });

    return stop;
  }, []);

  if (error) {
    return (
      <p role="alert" className="rounded-2xl border-2 border-line p-4 font-medium">
        ⚠ {error}
      </p>
    );
  }

  return (
    <div className="relative aspect-square overflow-hidden rounded-2xl bg-black">
      <video ref={videoRef} muted playsInline className="size-full object-cover" />
      <span aria-hidden className="absolute inset-[18%] rounded-xl border-4 border-white/90" />
      <p className="absolute inset-x-0 bottom-3 text-center text-sm font-semibold text-white">
        Apuntá al QR
      </p>
    </div>
  );
}
