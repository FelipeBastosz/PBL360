import { resolveRelationType } from '@/shared/testing/typeorm-metadata';
import { getMetadataArgsStorage } from 'typeorm';
import {
  DEFAULT_SYSTEM_COLOR,
  DEFAULT_USER_THEME,
  MAX_FAVORITE_COLORS,
  UserPreferences,
} from './user-preferences.entity';
import { User } from './user.entity';
import { UserTheme } from '../enums/user-theme.enum';
import { InvalidUserError } from '../errors/invalid-user.error';

const TEN_COLORS = Array.from(
  { length: MAX_FAVORITE_COLORS },
  (_, index) => `#00000${index.toString(16)}`,
);

describe('UserPreferences', () => {
  it('creates default preferences with LIGHT theme, DEFAULT_SYSTEM_COLOR and empty favorites', () => {
    const preferences = UserPreferences.defaults('user-1');

    expect(preferences.userId).toBe('user-1');
    expect(preferences.theme).toBe(DEFAULT_USER_THEME);
    expect(preferences.color).toBe(DEFAULT_SYSTEM_COLOR);
    expect(preferences.color).toBe('#000077');
    expect(preferences.favoriteColors).toEqual([]);
  });

  it('normalizes lowercase hex colors and deduplicates favorite colors preserving order on create', () => {
    const preferences = UserPreferences.create({
      userId: 'user-1',
      theme: UserTheme.DARK,
      color: '#ff00aa',
      favoriteColors: ['#1e88e5', '#ff00aa', '#1E88E5', '#2e7d32', '#FF00AA'],
    });

    expect(preferences.theme).toBe(UserTheme.DARK);
    expect(preferences.color).toBe('#FF00AA');
    expect(preferences.favoriteColors).toEqual(['#1E88E5', '#FF00AA', '#2E7D32']);
  });

  it('applies defaults for omitted fields on create', () => {
    const themeOnly = UserPreferences.create({ userId: 'user-1', theme: UserTheme.DARK });
    const colorOnly = UserPreferences.create({ userId: 'user-1', color: '#1a2b3c' });
    const favoritesOnly = UserPreferences.create({
      userId: 'user-1',
      favoriteColors: ['#abcdef'],
    });

    expect(themeOnly.theme).toBe(UserTheme.DARK);
    expect(themeOnly.color).toBe(DEFAULT_SYSTEM_COLOR);
    expect(themeOnly.favoriteColors).toEqual([]);
    expect(colorOnly.theme).toBe(DEFAULT_USER_THEME);
    expect(colorOnly.color).toBe('#1A2B3C');
    expect(colorOnly.favoriteColors).toEqual([]);
    expect(favoritesOnly.theme).toBe(DEFAULT_USER_THEME);
    expect(favoritesOnly.color).toBe(DEFAULT_SYSTEM_COLOR);
    expect(favoritesOnly.favoriteColors).toEqual(['#ABCDEF']);
  });

  it('returns a new instance preserving unsent fields and allowing favorite clearing on withUpdates', () => {
    const original = UserPreferences.create({
      userId: 'user-1',
      theme: UserTheme.DARK,
      color: '#112233',
      favoriteColors: ['#1e88e5', '#2e7d32'],
    });

    const updatedColor = original.withUpdates({ color: '#abcdef' });
    const updatedTheme = updatedColor.withUpdates({ theme: UserTheme.LIGHT });
    const clearedFavorites = updatedTheme.withUpdates({ favoriteColors: [] });

    expect(original.color).toBe('#112233');
    expect(original.favoriteColors).toEqual(['#1E88E5', '#2E7D32']);
    expect(updatedColor.theme).toBe(UserTheme.DARK);
    expect(updatedColor.color).toBe('#ABCDEF');
    expect(updatedColor.favoriteColors).toEqual(['#1E88E5', '#2E7D32']);
    expect(updatedTheme.theme).toBe(UserTheme.LIGHT);
    expect(updatedTheme.color).toBe('#ABCDEF');
    expect(updatedTheme.favoriteColors).toEqual(['#1E88E5', '#2E7D32']);
    expect(clearedFavorites.favoriteColors).toEqual([]);
  });

  it('accepts up to MAX_FAVORITE_COLORS favorite colors and normalizes them to uppercase', () => {
    const normalized = UserPreferences.normalizeFavoriteColors(TEN_COLORS);

    expect(normalized).toHaveLength(MAX_FAVORITE_COLORS);
    expect(normalized[0]).toBe('#000000');
    expect(normalized[9]).toBe('#000009');
  });

  it.each([null, undefined, '', 'CLARO', 'AZUL', 123])(
    'rejects invalid theme value %p',
    (invalidTheme) => {
      expect(() => UserPreferences.parseTheme(invalidTheme)).toThrow(InvalidUserError);
    },
  );

  it.each([
    null,
    undefined,
    '',
    '#fff',
    '112233',
    '#GGGGGG',
    'blue',
    ' #112233',
    '#112233 ',
    '#11223344',
    123456,
  ])('rejects invalid color value %p', (invalidColor) => {
    expect(() => UserPreferences.normalizeColor(invalidColor)).toThrow(InvalidUserError);
  });

  it.each([
    null,
    undefined,
    '#112233',
    123,
    {},
    ['#fff'],
    ['112233'],
    ['#GGGGGG'],
    [' #112233'],
    ['#112233 '],
    [123],
    [null],
    [...TEN_COLORS, '#00000a'],
  ])('rejects invalid favoriteColors value %p', (invalidFavorites) => {
    expect(() => UserPreferences.normalizeFavoriteColors(invalidFavorites)).toThrow(
      InvalidUserError,
    );
  });

  it('maps the one-to-one user relationship', () => {
    const targets = getMetadataArgsStorage()
      .relations.filter((relation) => relation.target === UserPreferences)
      .map(resolveRelationType);

    expect(targets).toEqual([User]);
  });
});
