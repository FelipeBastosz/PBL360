import { ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsEnum, IsString, Matches, ValidateIf } from 'class-validator';
import {
  DEFAULT_SYSTEM_COLOR,
  HEX_COLOR_PATTERN,
  MAX_FAVORITE_COLORS,
} from '../../domain/entities/user-preferences.entity';
import { UserThemePayload } from './user-theme-payload.enum';

const isDefined = (_object: unknown, value: unknown): boolean => value !== undefined;

export { DEFAULT_SYSTEM_COLOR, MAX_FAVORITE_COLORS };

export class UpdateUserPreferencesDto {
  @ApiPropertyOptional({
    enum: UserThemePayload,
    example: UserThemePayload.ESCURO,
    description:
      'Tema da interface. Aceita CLARO ou ESCURO. Quando omitido, preserva o valor atual (padrão inicial: CLARO).',
  })
  @ValidateIf(isDefined)
  @IsEnum(UserThemePayload, { message: 'O tema deve ser CLARO ou ESCURO.' })
  tema?: UserThemePayload;

  @ApiPropertyOptional({
    type: String,
    pattern: HEX_COLOR_PATTERN.source,
    example: DEFAULT_SYSTEM_COLOR,
    description:
      `Cor principal no formato hexadecimal completo #RRGGBB (normalizada para maiúsculas). ` +
      `Envie ${DEFAULT_SYSTEM_COLOR} para restaurar a cor padrão do sistema. ` +
      `Quando omitida, preserva o valor atual (padrão inicial: ${DEFAULT_SYSTEM_COLOR}).`,
  })
  @ValidateIf(isDefined)
  @IsString({ message: 'A cor deve estar no formato hexadecimal completo #RRGGBB.' })
  @Matches(HEX_COLOR_PATTERN, {
    message: 'A cor deve estar no formato hexadecimal completo #RRGGBB.',
  })
  cor?: string;

  @ApiPropertyOptional({
    type: [String],
    maxItems: MAX_FAVORITE_COLORS,
    example: ['#1E88E5', '#2E7D32'],
    description:
      `Lista de até ${MAX_FAVORITE_COLORS} cores favoritas no formato hexadecimal completo #RRGGBB ` +
      '(normalizadas para maiúsculas e sem duplicatas). Envie [] para limpar os favoritos. ' +
      'Quando omitida, preserva a lista atual (padrão inicial: []).',
  })
  @ValidateIf(isDefined)
  @IsArray({ message: 'As cores favoritas devem ser enviadas em uma lista.' })
  @ArrayMaxSize(MAX_FAVORITE_COLORS, {
    message: `É permitido salvar no máximo ${MAX_FAVORITE_COLORS} cores favoritas.`,
  })
  @IsString({
    each: true,
    message: 'Cada cor favorita deve estar no formato hexadecimal completo #RRGGBB.',
  })
  @Matches(HEX_COLOR_PATTERN, {
    each: true,
    message: 'Cada cor favorita deve estar no formato hexadecimal completo #RRGGBB.',
  })
  coresFavoritas?: string[];
}
