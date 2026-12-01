import { roundGrade, roundToDecimals } from './grade-precision';

describe('grade-precision', () => {
  describe('roundGrade', () => {
    it.each([
      [8.55, 8.6],
      [8.54, 8.5],
      [7, 7],
      [7.0, 7],
      [7.04, 7.0],
      [9.95, 10],
    ])('rounds %p to one decimal place as %p', (input, expected) => {
      expect(roundGrade(input)).toBe(expected);
    });

    it('correctly handles classic JavaScript floating-point errors', () => {
      expect(roundGrade(0.1 + 0.2)).toBe(0.3);
      expect(roundGrade(0.7 + 0.1)).toBe(0.8);
      expect(roundGrade(0.2 + 0.4)).toBe(0.6);
      expect(roundGrade(1.05)).toBe(1.1);
      expect(roundGrade(8.55)).toBe(8.6);
    });

    it.each([
      ['10 / 3', 10 / 3, 3.3],
      ['7 / 3', 7 / 3, 2.3],
      ['2 / 3', 2 / 3, 0.7],
      ['1 / 6', 1 / 6, 0.2],
      ['5 / 6', 5 / 6, 0.8],
      ['1 / 7', 1 / 7, 0.1],
      ['22 / 7', 22 / 7, 3.1],
    ])('rounds the periodic fraction %s to %p', (_label, input, expected) => {
      expect(roundGrade(input)).toBe(expected);
    });

    it.each([null, undefined, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
      'returns null for the missing or non-finite value %p',
      (input) => {
        expect(roundGrade(input)).toBeNull();
      },
    );

    it.each([0, -0.01, -0])('returns positive zero for %p', (input) => {
      expect(roundGrade(input)).toBe(0);
    });
  });

  describe('roundToDecimals', () => {
    it.each([
      [1.005, 2, 1.01],
      [8.555, 2, 8.56],
      [8.554, 2, 8.55],
      [10 / 3, 3, 3.333],
      [7.89, 0, 8],
      [7.12, 0, 7],
    ])('rounds %p to %p decimal places as %p', (input, decimals, expected) => {
      expect(roundToDecimals(input, decimals)).toBe(expected);
    });

    it('defaults to 1 decimal place when decimals argument is omitted', () => {
      expect(roundToDecimals(8.74)).toBe(8.7);
      expect(roundToDecimals(8.76)).toBe(8.8);
    });

    it('returns null for invalid inputs', () => {
      expect(roundToDecimals(null, 2)).toBeNull();
      expect(roundToDecimals(undefined, 2)).toBeNull();
      expect(roundToDecimals(Number.NaN, 2)).toBeNull();
    });
  });
});
