import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JWT_SECURITY_SCHEME } from '@/config/swagger.config';
import { ErrorResponseDto } from '@/shared/dtos/error-response.dto';
import {
  DEFAULT_SYSTEM_COLOR,
  MAX_FAVORITE_COLORS,
} from '../../domain/entities/user-preferences.entity';
import { UpdateUserPreferencesDto } from '../../application/dtos/update-user-preferences.dto';
import { UserPreferencesResponseDto } from '../../application/dtos/user-preferences-response.dto';

const UNAUTHORIZED_EXAMPLE = {
  statusCode: 401,
  message: 'Token de autenticação inválido ou expirado.',
  error: 'Unauthorized',
};

const BAD_REQUEST_EXAMPLE = {
  statusCode: 400,
  message: [
    'O tema deve ser CLARO ou ESCURO.',
    'A cor deve estar no formato hexadecimal completo #RRGGBB.',
    'Cada cor favorita deve estar no formato hexadecimal completo #RRGGBB.',
  ],
  error: 'Bad Request',
};

export const GetUserPreferencesSwaggerDocs = applyDecorators(
  ApiBearerAuth(JWT_SECURITY_SCHEME),
  ApiOperation({
    summary: 'Consulta as preferências de tema, cor e cores favoritas da conta autenticada',
    description:
      'Retorna o tema (`CLARO` ou `ESCURO`), a cor hexadecimal `#RRGGBB` e a lista de cores favoritas ' +
      'salvos para o usuário autenticado (professor ou aluno). Quando ainda não há preferências salvas, ' +
      `retorna \`CLARO\`, \`${DEFAULT_SYSTEM_COLOR}\` e \`[]\`.`,
  }),
  ApiOkResponse({
    description: 'Preferências atuais da conta autenticada.',
    type: UserPreferencesResponseDto,
  }),
  ApiUnauthorizedResponse({
    description: 'JWT não informado, inválido ou expirado.',
    type: ErrorResponseDto,
    example: UNAUTHORIZED_EXAMPLE,
  }),
);

export const UpdateUserPreferencesSwaggerDocs = applyDecorators(
  ApiBearerAuth(JWT_SECURITY_SCHEME),
  ApiOperation({
    summary: 'Atualiza as preferências de tema, cor e cores favoritas da conta autenticada',
    description:
      'Aceita atualização parcial (`tema`, `cor` e/ou `coresFavoritas`). O campo omitido preserva o valor atual ' +
      `(ou assume o padrão inicial: \`CLARO\`, \`${DEFAULT_SYSTEM_COLOR}\` e \`[]\`). ` +
      `Para restaurar a cor padrão do sistema, envie \`${DEFAULT_SYSTEM_COLOR}\`. ` +
      `\`coresFavoritas\` aceita até ${MAX_FAVORITE_COLORS} cores \`#RRGGBB\` (normalizadas para maiúsculas e sem duplicatas) ` +
      'ou `[]` para limpar os favoritos. Campos extras ou valores `null` são rejeitados com 400.',
  }),
  ApiBody({ type: UpdateUserPreferencesDto }),
  ApiOkResponse({
    description: 'Preferências atualizadas com sucesso.',
    type: UserPreferencesResponseDto,
  }),
  ApiBadRequestResponse({
    description:
      'Tema inválido, cor ou cor favorita fora do padrão #RRGGBB, excesso de cores favoritas, valor null ou campo não permitido.',
    type: ErrorResponseDto,
    example: BAD_REQUEST_EXAMPLE,
  }),
  ApiUnauthorizedResponse({
    description: 'JWT não informado, inválido ou expirado.',
    type: ErrorResponseDto,
    example: UNAUTHORIZED_EXAMPLE,
  }),
);
