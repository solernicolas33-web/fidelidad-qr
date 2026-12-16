/** 32 bytes en base64url, como los genera `create_staff_invite`. */
export function isInviteToken(value: string) {
  return /^[A-Za-z0-9_-]{43}$/.test(value);
}

export const INVITE_PROBLEMS: Record<string, { title: string; detail: string }> = {
  invalid: {
    title: "Este enlace no sirve",
    detail: "Está incompleto o el dueño generó otro. Pedile uno nuevo.",
  },
  expired: {
    title: "La invitación venció",
    detail: "Los enlaces duran 24 horas. Pedile uno nuevo al dueño del local.",
  },
  already_used: {
    title: "Este enlace ya se usó",
    detail: "Sirve para una sola persona. Pedile uno nuevo al dueño del local.",
  },
  already_owner: {
    title: "Ya sos dueño de este local",
    detail: "No hace falta que aceptes la invitación.",
  },
};
