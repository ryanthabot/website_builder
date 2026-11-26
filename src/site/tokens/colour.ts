// Colour maths: sRGB, OKLCH and WCAG contrast. Pure functions.

import { HEX_RE } from '../spec/design';

export interface RGB {
  r: number;
  g: number;
  b: number; // 0 to 255
}

export interface OKLCH {
  L: number; // 0 to 1
  C: number; // 0 to about 0.4
  H: number; // degrees, 0 to 360
}

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

/**
 * Whether a value is a colour `hexToRgb` reads: "#" and six hex digits, as a design writes one. A colour set holds no other.
 * The shape is the design format's own, so a colour set and a design cannot come to disagree about it.
 */
export function isHex(value: unknown): value is string {
  return typeof value === 'string' && HEX_RE.test(value);
}

export function rgbToHex({ r, g, b }: RGB): string {
  const part = (v: number): string => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

const toLinear = (c: number): number => {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const toSrgb = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) * 255;

export function rgbToOklab({ r, g, b }: RGB): { L: number; a: number; b: number } {
  const R = toLinear(r);
  const G = toLinear(g);
  const B = toLinear(b);
  const l = 0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B;
  const m = 0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B;
  const s = 0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B;
  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);
  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

export function oklabToRgb({ L, a, b }: { L: number; a: number; b: number }): RGB {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  return {
    r: toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  };
}

export function toLch(hex: string): OKLCH {
  const { L, a, b } = rgbToOklab(hexToRgb(hex));
  return { L, C: Math.hypot(a, b), H: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

/** Writes an OKLCH colour as hex. A colour outside the sRGB range keeps its lightness and hue, and loses chroma until it fits. */
export function fromLch({ L, C, H }: OKLCH): string {
  const rad = (H * Math.PI) / 180;
  const make = (chroma: number): RGB => oklabToRgb({ L, a: Math.cos(rad) * chroma, b: Math.sin(rad) * chroma });
  const fits = ({ r, g, b }: RGB): boolean => [r, g, b].every((v) => v >= -0.5 && v <= 255.5);
  let chroma = C;
  if (!fits(make(C))) {
    let low = 0;
    let high = C;
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2;
      if (fits(make(mid))) low = mid;
      else high = mid;
    }
    chroma = low;
  }
  return rgbToHex(make(chroma));
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** The WCAG contrast ratio, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Mixes two colours. 0 is all of `from`, 1 is all of `to`. */
export function mix(from: string, to: string, amount: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  return rgbToHex({ r: a.r + (b.r - a.r) * amount, g: a.g + (b.g - a.g) * amount, b: a.b + (b.b - a.b) * amount });
}
