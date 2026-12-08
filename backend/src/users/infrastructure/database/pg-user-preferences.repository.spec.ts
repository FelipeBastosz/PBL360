import {
  DEFAULT_SYSTEM_COLOR,
  DEFAULT_USER_THEME,
} from '../../domain/entities/user-preferences.entity';
import { PgUserPreferencesRepository } from './pg-user-preferences.repository';

import { stub } from '@/shared/testing/stub';
describe('PgUserPreferencesRepository', () => {
  const preferences = {
    userId: 'u1',
    theme: DEFAULT_USER_THEME,
    color: DEFAULT_SYSTEM_COLOR,
    favoriteColors: ['#1E88E5'],
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-02T00:00:00Z'),
  };

  it('returns null for missing preferences, maps a saved row, and defaults null favoriteColors to []', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([preferences])
      .mockResolvedValueOnce([{ ...preferences, favoriteColors: null }]);
    const create = jest.fn((row: unknown) => row);
    const repository = new PgUserPreferencesRepository(stub({ query, create }));

    await expect(repository.findByUserId('u1')).resolves.toBeNull();
    await expect(repository.findByUserId('u1')).resolves.toEqual(preferences);
    await expect(repository.findByUserId('u1')).resolves.toEqual({
      ...preferences,
      favoriteColors: [],
    });
    expect(create).toHaveBeenNthCalledWith(1, preferences);
    expect(create).toHaveBeenNthCalledWith(2, { ...preferences, favoriteColors: [] });
  });

  it('upserts partial values preserving favoriteColors with null and updates explicit arrays including []', async () => {
    const cleared = { ...preferences, favoriteColors: [] };
    const query = jest
      .fn()
      .mockResolvedValueOnce([preferences])
      .mockResolvedValueOnce([preferences])
      .mockResolvedValueOnce([cleared])
      .mockResolvedValueOnce([]);
    const create = jest.fn((row: unknown) => row);
    const repository = new PgUserPreferencesRepository(stub({ query, create }));

    await expect(repository.upsert('u1', { color: '#123456' })).resolves.toEqual(preferences);
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('COALESCE($4::text[], user_preferences.favorite_colors)'),
      ['u1', null, '#123456', null, DEFAULT_USER_THEME, DEFAULT_SYSTEM_COLOR],
    );

    await expect(repository.upsert('u1', { favoriteColors: ['#1E88E5'] })).resolves.toEqual(
      preferences,
    );
    expect(query).toHaveBeenNthCalledWith(2, expect.stringContaining('ON CONFLICT (user_id)'), [
      'u1',
      null,
      null,
      ['#1E88E5'],
      DEFAULT_USER_THEME,
      DEFAULT_SYSTEM_COLOR,
    ]);

    await expect(repository.upsert('u1', { favoriteColors: [] })).resolves.toEqual(cleared);
    expect(query).toHaveBeenNthCalledWith(3, expect.stringContaining('ON CONFLICT (user_id)'), [
      'u1',
      null,
      null,
      [],
      DEFAULT_USER_THEME,
      DEFAULT_SYSTEM_COLOR,
    ]);

    await expect(repository.upsert('u1', {})).rejects.toThrow(
      'Failed to persist preferences for user u1.',
    );
  });
});
