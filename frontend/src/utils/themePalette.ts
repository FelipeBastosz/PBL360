import type { SystemColorPreset, ThemePreference, UserPreferences } from '@/types/preferences';
import {
  clamp,
  getBestContrastColor,
  getContrastRatio,
  hexToRgb,
  hslToRgb,
  isValidHexColor,
  mixHex,
  rgbToHex,
  rgbToHsl,
  toRgbChannels,
} from './colorMath';

export const DEFAULT_SYSTEM_COLOR = '#000077';
export const DEFAULT_THEME: ThemePreference = 'CLARO';
export const MAX_FAVORITE_COLORS = 10;

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  tema: DEFAULT_THEME,
  cor: DEFAULT_SYSTEM_COLOR,
  coresFavoritas: [],
};

export const LIGHT_SURFACE_HEX = '#FFFFFF';
export const DARK_SURFACE_HEX = '#0D1117';
export const DARK_ELEVATED_HEX = '#161D2B';
export const DARK_CARD_HEX = '#1C2536';

export const SYSTEM_COLOR_PALETTE: readonly SystemColorPreset[] = [
  { id: 'wine-red', name: 'Vermelho Vinho', hex: '#7F1D1D' },
  { id: 'red', name: 'Vermelho', hex: '#B91C1C' },
  { id: 'terracotta', name: 'Terracota', hex: '#C2410C' },
  { id: 'dark-green', name: 'Verde Escuro', hex: '#166534' },
  { id: 'teal', name: 'Verde Petróleo', hex: '#0F766E' },
  { id: 'light-blue', name: 'Azul Claro', hex: '#0369A1' },
  { id: 'default-blue', name: 'Azul Padrão', hex: DEFAULT_SYSTEM_COLOR, isDefault: true },
  { id: 'purple', name: 'Roxo', hex: '#4C1D95' },
  { id: 'lilac', name: 'Lilás', hex: '#9333EA' },
  { id: 'black', name: 'Preto', hex: '#18181B' },
] as const;

export interface BrandScale {
  50: string;
  100: string;
  200: string;
  300: string;
  400: string;
  500: string;
  600: string;
  700: string;
  800: string;
  900: string;
  950: string;
}

export interface DerivedBrandTokens {
  scale: BrandScale;
  primary: string;
  primaryHover: string;
  primaryBorder: string;
  onPrimary: string;
  accent: string;
  stripe: string;
  soft: string;
  softHover: string;
  border: string;
  ring: string;
  shadow: string;
  themeColorMeta: string;
}

export function normalizeHexColor(value: string | null | undefined): string {
  if (!value) return DEFAULT_SYSTEM_COLOR;
  const trimmed = value.trim().toUpperCase();
  return isValidHexColor(trimmed) ? trimmed : DEFAULT_SYSTEM_COLOR;
}

export function normalizeThemePreference(value: string | null | undefined): ThemePreference {
  return value === 'ESCURO' ? 'ESCURO' : 'CLARO';
}

export function normalizeFavoriteColors(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of value) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().toUpperCase();
    if (!isValidHexColor(trimmed) || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= MAX_FAVORITE_COLORS) break;
  }

  return result;
}

export function normalizeUserPreferences(input?: Partial<UserPreferences> | null): UserPreferences {
  return {
    tema: normalizeThemePreference(input?.tema),
    cor: normalizeHexColor(input?.cor),
    coresFavoritas: normalizeFavoriteColors(input?.coresFavoritas),
  };
}

export function getSystemColorPreset(hex: string): SystemColorPreset | undefined {
  const normalized = normalizeHexColor(hex);
  return SYSTEM_COLOR_PALETTE.find((preset) => preset.hex === normalized);
}

export function getColorDisplayName(hex: string): string {
  const normalized = normalizeHexColor(hex);
  return getSystemColorPreset(normalized)?.name ?? normalized;
}

const LIGHT_PRIMARY_BORDER_THRESHOLD = 1.8;
const DARK_PRIMARY_BORDER_THRESHOLD = 1.5;

function isNeutralColor(hex: string): boolean {
  return rgbToHsl(hexToRgb(hex)).s < 0.12;
}

function ensureMinLightContrast(baseHex: string, minRatio: number): string {
  let candidate = baseHex;
  for (let step = 1; step <= 12; step += 1) {
    if (getContrastRatio(candidate, LIGHT_SURFACE_HEX) >= minRatio) return candidate;
    candidate = mixHex(baseHex, '#000000', step * 0.08);
  }
  return candidate;
}

function deriveDarkModeAccent(baseHex: string): string {
  if (isNeutralColor(baseHex)) return '#E4E4E7';
  const hsl = rgbToHsl(hexToRgb(baseHex));
  const saturation = clamp(hsl.s, 0.65, 0.88);
  let candidate = baseHex;

  for (let l = 0.66; l <= 0.88; l += 0.02) {
    candidate = rgbToHex(hslToRgb({ h: hsl.h, s: saturation, l }));
    if (getContrastRatio(candidate, DARK_CARD_HEX) >= 5.5) return candidate;
  }
  return candidate;
}

function buildLightScale(baseHex: string, tintBase: string, primaryHover: string): BrandScale {
  return {
    50: mixHex(tintBase, '#FFFFFF', 0.92),
    100: mixHex(tintBase, '#FFFFFF', 0.84),
    200: mixHex(tintBase, '#FFFFFF', 0.7),
    300: mixHex(tintBase, '#FFFFFF', 0.48),
    400: mixHex(tintBase, '#FFFFFF', 0.3),
    500: mixHex(tintBase, '#FFFFFF', 0.16),
    600: mixHex(tintBase, '#FFFFFF', 0.08),
    700: primaryHover,
    800: mixHex(baseHex, '#000000', 0.2),
    900: baseHex,
    950: mixHex(baseHex, '#000000', 0.4),
  };
}

function deriveLightTokens(baseHex: string): DerivedBrandTokens {
  const hsl = rgbToHsl(hexToRgb(baseHex));
  const isLightPrimary =
    getContrastRatio(baseHex, LIGHT_SURFACE_HEX) < LIGHT_PRIMARY_BORDER_THRESHOLD;
  const primaryHover =
    hsl.l < 0.28 ? mixHex(baseHex, '#FFFFFF', 0.14) : mixHex(baseHex, '#000000', 0.14);
  const accent = ensureMinLightContrast(baseHex, 4.5);
  const stripe = ensureMinLightContrast(baseHex, 3.0);
  const tintBase = isLightPrimary ? accent : baseHex;
  const soft = mixHex(tintBase, '#FFFFFF', 0.92);
  const softHover = mixHex(tintBase, '#FFFFFF', 0.85);
  const border = mixHex(tintBase, '#FFFFFF', 0.72);

  return {
    scale: buildLightScale(baseHex, tintBase, primaryHover),
    primary: baseHex,
    primaryHover,
    primaryBorder: isLightPrimary ? mixHex(accent, LIGHT_SURFACE_HEX, 0.62) : 'transparent',
    onPrimary: getBestContrastColor(baseHex),
    accent,
    stripe,
    soft,
    softHover,
    border,
    ring: `rgb(${toRgbChannels(accent)} / 0.16)`,
    shadow: `rgb(${toRgbChannels(tintBase)} / ${isLightPrimary ? 0.22 : 0.45})`,
    themeColorMeta: baseHex,
  };
}

function resolveDarkPrimaryHover(
  primary: string,
  isDarkNeutral: boolean,
  lightness: number,
): string {
  if (isDarkNeutral) return '#3F3F46';
  return lightness > 0.72 ? mixHex(primary, '#000000', 0.14) : mixHex(primary, '#FFFFFF', 0.14);
}

function resolveDarkPrimaryBorder(primary: string, accent: string, neutral: boolean): string {
  if (neutral) return '#52525B';
  const opacity =
    getContrastRatio(primary, DARK_ELEVATED_HEX) < DARK_PRIMARY_BORDER_THRESHOLD ? 0.5 : 0.32;
  return `rgb(${toRgbChannels(accent)} / ${opacity})`;
}

type DarkScaleInputs = {
  primary: string;
  primaryHover: string;
  accent: string;
  soft: string;
  softHover: string;
  border: string;
};

function buildDarkScale({
  primary,
  primaryHover,
  accent,
  soft,
  softHover,
  border,
}: DarkScaleInputs): BrandScale {
  return {
    50: soft,
    100: softHover,
    200: border,
    300: mixHex(accent, '#9CA8BD', 0.35),
    400: mixHex(accent, DARK_ELEVATED_HEX, 0.45),
    500: mixHex(accent, DARK_ELEVATED_HEX, 0.3),
    600: accent,
    700: primaryHover,
    800: mixHex(primary, '#000000', 0.22),
    900: primary,
    950: mixHex(primary, '#000000', 0.42),
  };
}

function deriveDarkTokens(baseHex: string): DerivedBrandTokens {
  const hsl = rgbToHsl(hexToRgb(baseHex));
  const neutral = isNeutralColor(baseHex);
  const isDarkNeutral = neutral && hsl.l < 0.2;
  const accent = deriveDarkModeAccent(baseHex);
  const primary = isDarkNeutral ? '#27272A' : baseHex;
  const primaryHover = resolveDarkPrimaryHover(primary, isDarkNeutral, hsl.l);
  const primaryBorder = resolveDarkPrimaryBorder(primary, accent, neutral);
  const soft = neutral ? '#27272A' : mixHex(accent, DARK_ELEVATED_HEX, 0.84);
  const softHover = neutral ? '#32323A' : mixHex(accent, DARK_ELEVATED_HEX, 0.76);
  const border = neutral ? '#3F3F46' : mixHex(accent, DARK_ELEVATED_HEX, 0.66);

  return {
    scale: buildDarkScale({ primary, primaryHover, accent, soft, softHover, border }),
    primary,
    primaryHover,
    primaryBorder,
    onPrimary: getBestContrastColor(primary),
    accent,
    stripe: accent,
    soft,
    softHover,
    border,
    ring: `rgb(${toRgbChannels(accent)} / 0.28)`,
    shadow: 'rgb(0 0 0 / 0.55)',
    themeColorMeta: primary,
  };
}

export function deriveBrandTokens(hex: string, theme: ThemePreference): DerivedBrandTokens {
  const normalized = normalizeHexColor(hex);
  return theme === 'ESCURO' ? deriveDarkTokens(normalized) : deriveLightTokens(normalized);
}
