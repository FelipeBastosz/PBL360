import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JWT_SECURITY_SCHEME } from '@/config/swagger.config';
import { ErrorResponseDto } from '@/shared/dtos/error-response.dto';
import {
  SessionAttachmentResponseDto,
  UploadSessionAttachmentDto,
} from '../../application/dtos/session-attachment.dto';

const COMMON = [
  ApiBearerAuth(JWT_SECURITY_SCHEME),
  ApiUnauthorizedResponse({ description: 'JWT ausente ou inválido.', type: ErrorResponseDto }),
  ApiForbiddenResponse({
    description:
      'Usuário sem acesso à sala ou sem o papel necessário para manipular relatório de mesa.',
    type: ErrorResponseDto,
  }),
  ApiNotFoundResponse({ description: 'Sessão ou anexo não encontrado.', type: ErrorResponseDto }),
];

export const UploadSessionAttachmentSwaggerDocs = applyDecorators(
  ApiOperation({
    summary: 'Anexa um PDF à sessão',
    description:
      'Recebe o arquivo no campo `arquivo` e a categoria obrigatória (`RELATORIO_MESA` ou ' +
      '`ANEXO_SESSAO`, sem inferência pelo nome do arquivo) no campo `categoria` de um ' +
      '`multipart/form-data`, gravando o conteúdo no banco. Só aceita PDF (verificado pelo ' +
      'conteúdo) de até 10 MB. Cada sessão aceita um relatório de mesa, enviado pelo aluno ' +
      'designado como secretário da mesa.',
  }),
  ApiConsumes('multipart/form-data'),
  ApiBody({ type: UploadSessionAttachmentDto }),
  ApiCreatedResponse({ type: SessionAttachmentResponseDto }),
  ApiConflictResponse({
    description: 'Já existe um relatório de mesa para a sessão.',
    type: ErrorResponseDto,
  }),
  ApiBadRequestResponse({
    description: 'Arquivo ausente, que não é PDF, ou categoria ausente/inválida.',
    type: ErrorResponseDto,
  }),
  ApiPayloadTooLargeResponse({ description: 'Arquivo maior que 10 MB.', type: ErrorResponseDto }),
  ...COMMON,
);

export const ListSessionAttachmentsSwaggerDocs = applyDecorators(
  ApiOperation({ summary: 'Lista os anexos da sessão, do mais recente para o mais antigo' }),
  ApiOkResponse({ type: SessionAttachmentResponseDto, isArray: true }),
  ...COMMON,
);

export const DownloadSessionAttachmentSwaggerDocs = applyDecorators(
  ApiOperation({ summary: 'Baixa um anexo da sessão' }),
  ApiProduces('application/pdf'),
  ApiOkResponse({ description: 'O arquivo PDF.', schema: { type: 'string', format: 'binary' } }),
  ...COMMON,
);

export const DeleteSessionAttachmentSwaggerDocs = applyDecorators(
  ApiOperation({
    summary: 'Exclui um anexo da sessão',
    description:
      'O secretário da mesa pode excluir o relatório de mesa. Para anexos comuns, o professor ' +
      'vinculado à sala pode excluir qualquer arquivo e o aluno só pode excluir os que enviou.',
  }),
  ApiNoContentResponse({ description: 'Anexo excluído.' }),
  ...COMMON,
);
