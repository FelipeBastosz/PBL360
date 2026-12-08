import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { validationExceptionFactory } from '@/shared/pipes/validation-exception.factory';
import {
  DEFAULT_SYSTEM_COLOR,
  MAX_FAVORITE_COLORS,
  UpdateUserPreferencesDto,
} from './update-user-preferences.dto';
import { UserThemePayload } from './user-theme-payload.enum';

const createPipe = (): ValidationPipe =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: validationExceptionFactory,
  });

const validateBody = (body: unknown): Promise<UpdateUserPreferencesDto> =>
  createPipe().transform(body, {
    type: 'body',
    metatype: UpdateUserPreferencesDto,
  }) as Promise<UpdateUserPreferencesDto>;

const TEN_COLORS = Array.from(
  { length: MAX_FAVORITE_COLORS },
  (_, index) => `#00000${index.toString(16)}`,
);

describe('UpdateUserPreferencesDto', () => {
  it('accepts valid partial and complete payloads including lowercase hex, favorites and empty favorites', async () => {
    await expect(validateBody({ tema: UserThemePayload.ESCURO })).resolves.toMatchObject({
      tema: UserThemePayload.ESCURO,
    });
    await expect(validateBody({ cor: '#ff00aa' })).resolves.toMatchObject({
      cor: '#ff00aa',
    });
    await expect(validateBody({ coresFavoritas: [] })).resolves.toMatchObject({
      coresFavoritas: [],
    });
    await expect(validateBody({ coresFavoritas: TEN_COLORS })).resolves.toMatchObject({
      coresFavoritas: TEN_COLORS,
    });
    await expect(
      validateBody({
        tema: UserThemePayload.CLARO,
        cor: DEFAULT_SYSTEM_COLOR,
        coresFavoritas: ['#1e88e5', '#2E7D32'],
      }),
    ).resolves.toMatchObject({
      tema: UserThemePayload.CLARO,
      cor: DEFAULT_SYSTEM_COLOR,
      coresFavoritas: ['#1e88e5', '#2E7D32'],
    });
    await expect(validateBody({})).resolves.toEqual({});
  });

  it.each([
    ['invalid theme value', { tema: 'AZUL' }],
    ['english theme value', { tema: 'DARK' }],
    ['empty theme string', { tema: '' }],
    ['explicit null theme', { tema: null }],
    ['3-digit hex color', { cor: '#fff' }],
    ['hex color without hash', { cor: '112233' }],
    ['hex color with invalid characters', { cor: '#GGGGGG' }],
    ['empty color string', { cor: '' }],
    ['named color', { cor: 'blue' }],
    ['color with leading space', { cor: ' #112233' }],
    ['color with trailing space', { cor: '#112233 ' }],
    ['8-digit hex color', { cor: '#11223344' }],
    ['explicit null color', { cor: null }],
    ['explicit null favorite colors', { coresFavoritas: null }],
    ['non-array string favorite colors', { coresFavoritas: '#112233' }],
    ['non-array number favorite colors', { coresFavoritas: 123 }],
    ['non-array object favorite colors', { coresFavoritas: {} }],
    ['non-string item in favorite colors', { coresFavoritas: [123] }],
    ['null item in favorite colors', { coresFavoritas: [null] }],
    ['3-digit hex in favorite colors', { coresFavoritas: ['#fff'] }],
    ['invalid hex in favorite colors', { coresFavoritas: ['#112233', '#GGGGGG'] }],
    ['favorite color with leading space', { coresFavoritas: [' #112233'] }],
    ['favorite color with trailing space', { coresFavoritas: ['#112233 '] }],
    ['more than 10 favorite colors', { coresFavoritas: [...TEN_COLORS, '#00000a'] }],
    ['extra usuarioId field', { tema: UserThemePayload.ESCURO, usuarioId: 'other-user' }],
    ['extra userId field', { cor: '#112233', userId: 'other-user' }],
    ['extra id field', { id: 'other-user' }],
  ])('rejects %s with BadRequestException (400)', async (_label, payload) => {
    await expect(validateBody(payload)).rejects.toThrow(BadRequestException);
  });
});
