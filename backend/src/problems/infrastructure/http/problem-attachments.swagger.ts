import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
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
  ProblemAttachmentResponseDto,
  UploadProblemAttachmentDto,
} from '../../application/dtos/problem-attachment.dto';

const COMMON = [
  ApiBearerAuth(JWT_SECURITY_SCHEME),
  ApiUnauthorizedResponse({ description: 'JWT ausente ou inválido.', type: ErrorResponseDto }),
  ApiForbiddenResponse({
    description: 'O usuário não é professor vinculado nem aluno matriculado na sala.',
    type: ErrorResponseDto,
  }),
  ApiNotFoundResponse({ description: 'Problema ou anexo não encontrado.', type: ErrorResponseDto }),
];

export const UploadProblemAttachmentSwaggerDocs = applyDecorators(
  ApiOperation({
    summary: 'Anexa um PDF ao problema',
    description:
      'Recebe o arquivo no campo `arquivo` de um `multipart/form-data`. Só aceita PDF, ' +
      'verificado pelo conteúdo, de até 10 MB. O conteúdo é armazenado no banco, separado ' +
      'das entregas de alunos e dos anexos de sessão.',
  }),
  ApiConsumes('multipart/form-data'),
  ApiBody({ type: UploadProblemAttachmentDto }),
  ApiCreatedResponse({ type: ProblemAttachmentResponseDto }),
  ApiBadRequestResponse({
    description: 'Arquivo ausente ou inválido, ou conteúdo que não é PDF.',
    type: ErrorResponseDto,
  }),
  ApiPayloadTooLargeResponse({ description: 'Arquivo maior que 10 MB.', type: ErrorResponseDto }),
  ...COMMON,
);

export const ListProblemAttachmentsSwaggerDocs = applyDecorators(
  ApiOperation({ summary: 'Lista os anexos do problema, do mais recente para o mais antigo' }),
  ApiOkResponse({ type: ProblemAttachmentResponseDto, isArray: true }),
  ...COMMON,
);

export const DownloadProblemAttachmentSwaggerDocs = applyDecorators(
  ApiOperation({ summary: 'Baixa um anexo do problema' }),
  ApiProduces('application/pdf'),
  ApiOkResponse({ description: 'O arquivo PDF.', schema: { type: 'string', format: 'binary' } }),
  ...COMMON,
);

export const DeleteProblemAttachmentSwaggerDocs = applyDecorators(
  ApiOperation({
    summary: 'Exclui um anexo do problema',
    description:
      'O professor responsável ou um co-tutor pode excluir qualquer anexo; o aluno só pode ' +
      'excluir os anexos que ele mesmo enviou.',
  }),
  ApiNoContentResponse({ description: 'Anexo excluído.' }),
  ...COMMON,
);
