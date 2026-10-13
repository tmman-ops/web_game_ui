import type { Country } from './api';

/** Atlas palette for countries: jade, vermilion, blue, ochre (in that preference order). */
export const COUNTRY_PALETTE = ['#3f8a68', '#c4553b', '#3e6fa8', '#c8973b'] as const;
/** Neutral (unowned) cities are plain grey: no hue, whatever the city's productivity tier. */
export const NEUTRAL_COLOR = '#a2a2a2';
/** Darker grey used for neutral outlines (instead of the brass castle ring). */
export const NEUTRAL_RING = '#7c7c7c';

export const RARITY_COLORS: Record<string, string> = {
  S: '#b23a2e',
  A: '#c08a2c',
  B: '#6f4fa0',
  C: '#3e6fa8',
  D: '#3f8a68',
  E: '#7d7466',
};
export const RARITY_ORDER = ['S', 'A', 'B', 'C', 'D', 'E'];

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hue(hex: string): number | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return null;
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

const PALETTE_HUES = COUNTRY_PALETTE.map((c) => hue(c) ?? 0);

/**
 * Maps the server's country colours onto the atlas palette while keeping each country's
 * hue family (a green country stays jade, a red one vermilion). Unique assignment.
 */
export function countryColors(countries: Country[]): Map<string, string> {
  const result = new Map<string, string>();
  const free = new Set(COUNTRY_PALETTE.map((_, i) => i));
  const sorted = [...countries].sort((a, b) => a.id.localeCompare(b.id));
  const pairs: { country: Country; idx: number; dist: number }[] = [];
  for (const country of sorted) {
    const h = hue(country.color);
    COUNTRY_PALETTE.forEach((_, idx) => {
      const diff = h === null ? 180 : Math.min(Math.abs(h - PALETTE_HUES[idx]), 360 - Math.abs(h - PALETTE_HUES[idx]));
      pairs.push({ country, idx, dist: diff });
    });
  }
  pairs.sort((a, b) => a.dist - b.dist);
  for (const p of pairs) {
    if (result.has(p.country.id) || !free.has(p.idx)) continue;
    result.set(p.country.id, COUNTRY_PALETTE[p.idx]);
    free.delete(p.idx);
  }
  // More countries than palette entries: fall back to the server colour.
  for (const country of sorted) if (!result.has(country.id)) result.set(country.id, country.color || NEUTRAL_COLOR);
  return result;
}

export function hexToNumber(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0x999999;
  return (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
}

export function multiplierPercent(multiplier: number): number {
  return Math.round(multiplier * 100);
}

/**
 * Converts RGBA pixel data to greyscale in place (Rec. 601 luma), keeping alpha. Used to
 * derive neutral-city icons from the painted city sprites so tier art carries no colour.
 */
export function desaturateRgba(data: Uint8ClampedArray): Uint8ClampedArray {
  for (let i = 0; i + 3 < data.length; i += 4) {
    const l = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    data[i] = l;
    data[i + 1] = l;
    data[i + 2] = l;
  }
  return data;
}

/** True when a colour has no hue (pure grey). */
export function isGrey(hex: string): boolean {
  return hue(hex) === null;
}
