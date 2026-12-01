import { describe, expect, it } from 'vitest';
import {
  clamp,
  CONTRAST_DARK_HEX,
  CONTRAST_LIGHT_HEX,
  getBestContrastColor,
  getContrastRatio,
  getRelativeLuminance,
  hexToHsv,
  hexToRgb,
  hslToRgb,
  hsvToHex,
  hsvToRgb,
  isValidHexColor,
  mixHex,
  rgbToHex,
  rgbToHsl,
  rgbToHsv,
  toRgbChannels,
} from './colorMath';

describe('colorMath basic utilities', () => {
  it('validates 6-digit hex colors strictly', () => {
    expect(isValidHexColor('#000077')).toBe(true);
    expect(isValidHexColor('#aBcDeF')).toBe(true);
    expect(isValidHexColor('#FFF')).toBe(false);
    expect(isValidHexColor('000077')).toBe(false);
    expect(isValidHexColor('#GGGGGG')).toBe(false);
  });

  it('clamps values within bounds', () => {
    expect(clamp(-5, 0, 255)).toBe(0);
    expect(clamp(300, 0, 255)).toBe(255);
    expect(clamp(128, 0, 255)).toBe(128);
  });

  it('converts between HEX, RGB, and RGB channels cleanly', () => {
    expect(hexToRgb('#0F766E')).toEqual({ r: 15, g: 118, b: 110 });
    expect(rgbToHex({ r: 15, g: 118, b: 110 })).toBe('#0F766E');
    expect(rgbToHex({ r: -10, g: 127.6, b: 999 })).toBe('#0080FF');
    expect(toRgbChannels('#0F766E')).toBe('15 118 110');
  });

  it('mixes hex colors with clamped weights', () => {
    expect(mixHex('#000000', '#FFFFFF', 0)).toBe('#000000');
    expect(mixHex('#000000', '#FFFFFF', 1)).toBe('#FFFFFF');
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(mixHex('#000000', '#FFFFFF', -2)).toBe('#000000');
    expect(mixHex('#000000', '#FFFFFF', 5)).toBe('#FFFFFF');
  });
});

describe('HSL and contrast utilities', () => {
  it('converts RGB to HSL and back for chromatic and achromatic colors', () => {
    expect(rgbToHsl({ r: 128, g: 128, b: 128 })).toMatchObject({ h: 0, s: 0 });
    expect(hslToRgb({ h: 0, s: 0, l: 0.5 })).toEqual({ r: 128, g: 128, b: 128 });

    const samples = [
      { r: 255, g: 0, b: 0 },
      { r: 0, g: 255, b: 0 },
      { r: 0, g: 0, b: 255 },
      { r: 15, g: 118, b: 110 },
      { r: 147, g: 51, b: 234 },
    ];
    for (const rgb of samples) {
      const roundTripped = hslToRgb(rgbToHsl(rgb));
      expect(roundTripped).toEqual(rgb);
    }
  });

  it('computes relative luminance, WCAG contrast ratio, and best contrast color', () => {
    expect(getRelativeLuminance('#000000')).toBeCloseTo(0, 5);
    expect(getRelativeLuminance('#FFFFFF')).toBeCloseTo(1, 5);
    expect(getContrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);

    expect(getBestContrastColor('#000077')).toBe(CONTRAST_LIGHT_HEX);
    expect(getBestContrastColor('#000000')).toBe(CONTRAST_LIGHT_HEX);
    expect(getBestContrastColor('#FFFFFF')).toBe(CONTRAST_DARK_HEX);
    expect(getBestContrastColor('#FFFF00')).toBe(CONTRAST_DARK_HEX);
    expect(getBestContrastColor('#FACC15')).toBe(CONTRAST_DARK_HEX);
  });
});

describe('HSV conversions', () => {
  it('covers all 6 hue sectors in hsvToRgb and rgbToHsv', () => {
    const sectors: Array<{ hue: number; rgb: { r: number; g: number; b: number }; hex: string }> = [
      { hue: 30, rgb: { r: 255, g: 128, b: 0 }, hex: '#FF8000' },
      { hue: 90, rgb: { r: 128, g: 255, b: 0 }, hex: '#80FF00' },
      { hue: 150, rgb: { r: 0, g: 255, b: 128 }, hex: '#00FF80' },
      { hue: 210, rgb: { r: 0, g: 128, b: 255 }, hex: '#0080FF' },
      { hue: 270, rgb: { r: 128, g: 0, b: 255 }, hex: '#8000FF' },
      { hue: 330, rgb: { r: 255, g: 0, b: 128 }, hex: '#FF0080' },
    ];

    for (const { hue, rgb, hex } of sectors) {
      expect(hsvToRgb({ h: hue, s: 1, v: 1 })).toEqual(rgb);
      expect(hsvToHex({ h: hue, s: 1, v: 1 })).toBe(hex);
      const back = rgbToHsv(rgb);
      expect(back.h).toBeCloseTo(hue, 0);
      expect(back.s).toBeCloseTo(1, 5);
      expect(back.v).toBeCloseTo(1, 5);
    }
  });

  it('handles achromatic colors (#000000, #FFFFFF, #808080) cleanly', () => {
    expect(hexToHsv('#000000')).toEqual({ h: 0, s: 0, v: 0 });
    expect(hexToHsv('#FFFFFF')).toEqual({ h: 0, s: 0, v: 1 });
    const gray = hexToHsv('#808080');
    expect(gray.h).toBe(0);
    expect(gray.s).toBe(0);
    expect(gray.v).toBeCloseTo(128 / 255, 5);

    expect(hsvToHex({ h: 240, s: 0, v: 0 })).toBe('#000000');
    expect(hsvToHex({ h: 240, s: 0, v: 1 })).toBe('#FFFFFF');
    expect(hsvToHex(gray)).toBe('#808080');
  });

  it('wraps hue bounds (0, 360, negative) and preserves exact hex round-trips', () => {
    expect(hsvToHex({ h: 0, s: 1, v: 1 })).toBe('#FF0000');
    expect(hsvToHex({ h: 360, s: 1, v: 1 })).toBe('#FF0000');
    expect(hsvToHex({ h: -60, s: 1, v: 1 })).toBe('#FF00FF');

    const roundTripColors = [
      '#000077',
      '#0F766E',
      '#7F1D1D',
      '#B91C1C',
      '#C2410C',
      '#166534',
      '#0369A1',
      '#4C1D95',
      '#9333EA',
      '#18181B',
      '#9751F2',
      '#FACC15',
    ];
    for (const hex of roundTripColors) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    }
  });
});
