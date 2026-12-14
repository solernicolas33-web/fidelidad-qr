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

/**
 * Variables CSS de la marca de un local. El texto sobre la marca es blanco o
 * negro, el de mayor contraste: con cualquier color supera 4.5:1.
 */
export function brandStyle(color: string): CSSProperties {
  const brand = HEX_PATTERN.test(color) ? color : FALLBACK_BRAND;
  const luminance = relativeLuminance(brand);
  const whiteContrast = 1.05 / (luminance + 0.05);
  const blackContrast = (luminance + 0.05) / 0.05;

  return {
    "--brand": brand,
    "--on-brand": whiteContrast >= blackContrast ? "#ffffff" : "#000000",
  } as CSSProperties;
}
