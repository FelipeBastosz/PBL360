import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  StreamableFile,
  UploadedFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  type AuthenticatedUserRef,
} from '@/shared/decorators/authenticated-user.decorator';
import { Roles } from '@/shared/decorators/roles.decorator';
import { UuidParam } from '@/shared/decorators/uuid-param.decorator';
import { contentDisposition } from '@/shared/http/content-disposition';
import { FileUpload, type UploadedFileBuffer } from '@/shared/http/file-upload';
import { UserType } from '@/users/domain/enums/user-type.enum';
import type { ProblemAttachmentResponseDto } from '../../application/dtos/problem-attachment.dto';
import { DeleteProblemAttachmentUseCase } from '../../application/use-cases/delete-problem-attachment.use-case';
import { DownloadProblemAttachmentUseCase } from '../../application/use-cases/download-problem-attachment.use-case';
import { ListProblemAttachmentsUseCase } from '../../application/use-cases/list-problem-attachments.use-case';
import {
  UploadProblemAttachmentUseCase,
  type UploadProblemAttachmentInput,
} from '../../application/use-cases/upload-problem-attachment.use-case';
import { MAX_PROBLEM_ATTACHMENT_BYTES } from '../../domain/entities/problem-attachment.entity';
import type {
  ProblemAttachmentFile,
  ProblemAttachmentSummary,
} from '../../domain/repositories/problem-attachment.repository';
import {
  DeleteProblemAttachmentSwaggerDocs,
  DownloadProblemAttachmentSwaggerDocs,
  ListProblemAttachmentsSwaggerDocs,
  UploadProblemAttachmentSwaggerDocs,
} from './problem-attachments.swagger';

const toResponse = (attachment: ProblemAttachmentSummary): ProblemAttachmentResponseDto => ({
  id: attachment.id,
  nomeArquivo: attachment.fileName,
  tipo: attachment.mimeType,
  tamanho: attachment.sizeBytes,
  enviadoPor: { id: attachment.uploader.id, nome: attachment.uploader.name },
  enviadoEm: attachment.createdAt,
});

const toStreamableFile = (file: ProblemAttachmentFile): StreamableFile =>
  new StreamableFile(file.content, {
    type: file.mimeType,
    length: file.content.length,
    disposition: contentDisposition(file.fileName),
  });

const toUploadInput = (
  roomId: string,
  problemId: string,
  member: AuthenticatedUserRef,
  file?: UploadedFileBuffer,
): UploadProblemAttachmentInput => ({
  roomId,
  problemId,
  member,
  fileName: file?.originalname,
  content: file?.buffer,
});

@ApiTags('Anexos do problema')
@Controller('salas/:salaId/problemas/:problemaId/anexos')
@Roles(UserType.TUTOR, UserType.STUDENT)
export class ProblemAttachmentsController {
  constructor(
    private readonly uploadAttachment: UploadProblemAttachmentUseCase,
    private readonly listAttachments: ListProblemAttachmentsUseCase,
    private readonly downloadAttachment: DownloadProblemAttachmentUseCase,
    private readonly deleteAttachment: DeleteProblemAttachmentUseCase,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @FileUpload({
    field: 'arquivo',
    maxBytes: MAX_PROBLEM_ATTACHMENT_BYTES,
    tooLargeMessage: 'O arquivo deve ter no máximo 10 MB.',
  })
  @UploadProblemAttachmentSwaggerDocs
  async upload(
    @UuidParam('salaId') roomId: string,
    @UuidParam('problemaId') problemId: string,
    @AuthenticatedUser() member: AuthenticatedUserRef,
    @UploadedFile() file?: UploadedFileBuffer,
  ): Promise<ProblemAttachmentResponseDto> {
    return toResponse(
      await this.uploadAttachment.execute(toUploadInput(roomId, problemId, member, file)),
    );
  }

  @Get()
  @ListProblemAttachmentsSwaggerDocs
  async list(
    @UuidParam('salaId') roomId: string,
    @UuidParam('problemaId') problemId: string,
    @AuthenticatedUser() member: AuthenticatedUserRef,
  ): Promise<ProblemAttachmentResponseDto[]> {
    const attachments = await this.listAttachments.execute({ roomId, problemId, member });
    return attachments.map(toResponse);
  }

  @Get(':anexoId/arquivo')
  @Header('Cache-Control', 'private, no-store')
  @DownloadProblemAttachmentSwaggerDocs
  async download(
    @UuidParam('salaId') roomId: string,
    @UuidParam('problemaId') problemId: string,
    @UuidParam('anexoId') attachmentId: string,
    @AuthenticatedUser() member: AuthenticatedUserRef,
  ): Promise<StreamableFile> {
    const file = await this.downloadAttachment.execute({ roomId, problemId, attachmentId, member });
    return toStreamableFile(file);
  }

  @Delete(':anexoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @DeleteProblemAttachmentSwaggerDocs
  async delete(
    @UuidParam('salaId') roomId: string,
    @UuidParam('problemaId') problemId: string,
    @UuidParam('anexoId') attachmentId: string,
    @AuthenticatedUser() member: AuthenticatedUserRef,
  ): Promise<void> {
    await this.deleteAttachment.execute({ roomId, problemId, attachmentId, member });
  }
}
