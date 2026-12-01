import { StreamableFile } from '@nestjs/common';
import { stub } from '@/shared/testing/stub';
import { UserType } from '@/users/domain/enums/user-type.enum';
import type { DeleteProblemAttachmentUseCase } from '../../application/use-cases/delete-problem-attachment.use-case';
import type { DownloadProblemAttachmentUseCase } from '../../application/use-cases/download-problem-attachment.use-case';
import type { ListProblemAttachmentsUseCase } from '../../application/use-cases/list-problem-attachments.use-case';
import type { UploadProblemAttachmentUseCase } from '../../application/use-cases/upload-problem-attachment.use-case';
import { ProblemAttachmentsController } from './problem-attachments.controller';

describe('ProblemAttachmentsController', () => {
  const member = { id: 'tutor-1', type: UserType.TUTOR };
  const createdAt = new Date('2026-10-14T12:00:00.000Z');
  const attachment = {
    id: 'attachment-1',
    fileName: 'enunciado.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 3,
    uploader: { id: 'tutor-1', name: 'Carlos' },
    createdAt,
  };
  const response = {
    id: 'attachment-1',
    nomeArquivo: 'enunciado.pdf',
    tipo: 'application/pdf',
    tamanho: 3,
    enviadoPor: { id: 'tutor-1', nome: 'Carlos' },
    enviadoEm: createdAt,
  };
  let upload: { execute: jest.Mock };
  let list: { execute: jest.Mock };
  let download: { execute: jest.Mock };
  let remove: { execute: jest.Mock };
  let controller: ProblemAttachmentsController;

  beforeEach(() => {
    upload = { execute: jest.fn() };
    list = { execute: jest.fn() };
    download = { execute: jest.fn() };
    remove = { execute: jest.fn() };
    controller = new ProblemAttachmentsController(
      stub<UploadProblemAttachmentUseCase>(upload),
      stub<ListProblemAttachmentsUseCase>(list),
      stub<DownloadProblemAttachmentUseCase>(download),
      stub<DeleteProblemAttachmentUseCase>(remove),
    );
  });

  describe('upload', () => {
    beforeEach(() => upload.execute.mockResolvedValue(attachment));

    it('returns the uploaded attachment in the response format', async () => {
      const file = { originalname: 'enunciado.pdf', buffer: Buffer.from('pdf') };

      await expect(controller.upload('room-1', 'problem-1', member, stub(file))).resolves.toEqual(
        response,
      );
    });

    it('passes the uploaded file name and content to the use case', async () => {
      const file = { originalname: 'enunciado.pdf', buffer: Buffer.from('pdf') };

      await controller.upload('room-1', 'problem-1', member, stub(file));

      expect(upload.execute.mock.calls).toEqual([
        [
          {
            roomId: 'room-1',
            problemId: 'problem-1',
            member,
            fileName: 'enunciado.pdf',
            content: Buffer.from('pdf'),
          },
        ],
      ]);
    });

    it('lets the use case reject a request without file', async () => {
      await controller.upload('room-1', 'problem-1', member);

      expect(upload.execute.mock.calls).toEqual([
        [
          {
            roomId: 'room-1',
            problemId: 'problem-1',
            member,
            fileName: undefined,
            content: undefined,
          },
        ],
      ]);
    });
  });

  describe('list', () => {
    it('maps every attachment of the problem', async () => {
      list.execute.mockResolvedValue([attachment]);

      await expect(controller.list('room-1', 'problem-1', member)).resolves.toEqual([response]);
      expect(list.execute.mock.calls).toEqual([
        [{ roomId: 'room-1', problemId: 'problem-1', member }],
      ]);
    });
  });

  describe('download', () => {
    const file = {
      fileName: 'enunciado.pdf',
      mimeType: 'application/pdf',
      content: Buffer.from('pdf'),
    };

    it('streams the stored content with its type and length', async () => {
      download.execute.mockResolvedValue(file);

      const streamed = await controller.download('room-1', 'problem-1', 'attachment-1', member);

      expect(streamed).toBeInstanceOf(StreamableFile);
      const { type, length, disposition } = streamed.getHeaders();
      expect([type, length]).toEqual(['application/pdf', 3]);
      expect(disposition).toContain('enunciado.pdf');
    });

    it('asks for the requested attachment on behalf of the member', async () => {
      download.execute.mockResolvedValue(file);

      await controller.download('room-1', 'problem-1', 'attachment-1', member);

      expect(download.execute.mock.calls).toEqual([
        [{ roomId: 'room-1', problemId: 'problem-1', attachmentId: 'attachment-1', member }],
      ]);
    });
  });

  describe('delete', () => {
    it('deletes the attachment on behalf of the member', async () => {
      remove.execute.mockResolvedValue(undefined);

      await expect(
        controller.delete('room-1', 'problem-1', 'attachment-1', member),
      ).resolves.toBeUndefined();
      expect(remove.execute.mock.calls).toEqual([
        [{ roomId: 'room-1', problemId: 'problem-1', attachmentId: 'attachment-1', member }],
      ]);
    });
  });
});
