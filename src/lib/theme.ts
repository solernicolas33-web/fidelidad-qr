import type { CSSProperties } from "react";

const HEX_PATTERN = /^#[0-9a-f]{6}$/i;
const FALLBACK_BRAND = "#1f2937";

function relativeLuminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: number, b: number) {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Contraste del texto que se usa sobre la marca (blanco o negro). */
export function textContrast(color: string) {
  const luminance = relativeLuminance(color);
  return Math.max(contrast(luminance, 1), contrast(luminance, 0));
}

/** Contraste de la marca contra la superficie clara de las tarjetas. */
export function surfaceContrast(color: string) {
  return contrast(relativeLuminance(color), 1);
}

/**
 * Variables CSS de la marca de un local. El texto sobre la marca es blanco o
 * negro, el de mayor contraste: con cualquier color supera 4.5:1.
 */
export function brandStyle(color: string): CSSProperties {
  const brand = HEX_PATTERN.test(color) ? color : FALLBACK_BRAND;
  const luminance = relativeLuminance(brand);

  const light = contrast(luminance, 1) >= contrast(luminance, 0);

  return {
    "--brand": brand,
    "--on-brand": light ? "#ffffff" : "#000000",
    // Hacia donde degradar la marca sin perder contraste con el texto.
    "--brand-shade": light ? "#000000" : "#ffffff",
  } as CSSProperties;
}
