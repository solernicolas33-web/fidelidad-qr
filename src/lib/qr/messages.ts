export type QrResult = { tone: "success" | "error"; title: string; detail?: string };

const ERRORS: Record<string, [title: string, detail: string]> = {
  expired: ["QR vencido", "Pedí que generen uno nuevo: duran 60 segundos."],
  already_used: ["Este QR ya se usó", "Cada QR sirve una sola vez."],
  invalid: ["QR no válido", "Puede ser de otro local o haber sido reemplazado."],
  wrong_purpose: ["Ese QR es de sello", "Acá solo se validan canjes de premio."],
  self_issued: ["No podés usar tu propio QR", "Tiene que validarlo otra persona."],
  card_full: ["Tu tarjeta está completa", "Canjeá el premio antes de sumar más sellos."],
  exceeds_target: [
    "Son demasiados sellos",
    "Este QR supera los sellos que te faltan para completar la tarjeta. Pedile al local un QR por menos sellos.",
  ],
  cooldown: ["Todavía no", "Tiene que pasar un rato entre un sello y otro."],
  not_enough_stamps: ["Faltan sellos", "La tarjeta no está completa."],
  rate_limited: ["Demasiados intentos", "Esperá un minuto y probá de nuevo."],
  forbidden: ["Sin permiso", "Tu cuenta no puede generar este QR."],
};

export function stampsLabel(count: number): string {
  return count === 1 ? "1 sello" : `${count} sellos`;
}

export function qrError(status: string): QrResult {
  const [title, detail] = ERRORS[status] ?? ["No se pudo completar", "Probá de nuevo."];
  return { tone: "error", title, detail };
}

export const NOT_OUR_QR: QrResult = {
  tone: "error",
  title: "Ese no es un QR de sello ni de canje",
  detail: "Escaneá el QR que se genera en el momento.",
};

export const NO_CONNECTION: QrResult = {
  tone: "error",
  title: "No pudimos confirmar",
  detail: "Revisá tu conexión y fijate en la tarjeta antes de reintentar.",
};
