import type { QrResult } from "@/lib/qr/messages";

/** El estado se comunica con icono y texto, no solo con color. */
export function ResultBanner({ result }: { result: QrResult }) {
  const success = result.tone === "success";

  return (
    <div
      role={success ? "status" : "alert"}
      className={`flex gap-3 rounded-2xl border-2 p-4 ${
        success ? "border-green-600 bg-green-600/10" : "border-red-600 bg-red-600/10"
      }`}
    >
      <span aria-hidden className="text-2xl leading-7">
        {success ? "✓" : "✕"}
      </span>
      <div>
        <p className="font-bold">{result.title}</p>
        {result.detail && <p className="text-sm">{result.detail}</p>}
      </div>
    </div>
  );
}
