export const QR_LIFETIME_MS = 60_000;

/** 32 bytes en base64url, como los genera `issue_qr_token`. */
export function isQrToken(value: string) {
  return /^[A-Za-z0-9_-]{43}$/.test(value);
}
