import { NotFoundError } from '@/shared/errors/application.error';
import { stub } from '@/shared/testing/stub';
import { UserType } from '@/users/domain/enums/user-type.enum';
import type { ProblemAttachmentRepository } from '../../domain/repositories/problem-attachment.repository';
import type { ProblemAttachmentAccessService } from '../services/problem-attachment-access.service';
import { DownloadProblemAttachmentUseCase } from './download-problem-attachment.use-case';

describe('DownloadProblemAttachmentUseCase', () => {
  const member = { id: 'student-1', type: UserType.STUDENT };
  const input = { roomId: 'room-1', problemId: 'problem-1', attachmentId: 'attachment-1', member };
  const file = {
    fileName: 'Material.pdf',
    mimeType: 'application/pdf',
    content: Buffer.from('%PDF-1.7\ncontent'),
  };
  let access: { assertMemberCanAccessProblem: jest.Mock };
  let attachments: { findFile: jest.Mock };
  let useCase: DownloadProblemAttachmentUseCase;

  beforeEach(() => {
    access = { assertMemberCanAccessProblem: jest.fn().mockResolvedValue(undefined) };
    attachments = { findFile: jest.fn() };
    useCase = new DownloadProblemAttachmentUseCase(
      stub<ProblemAttachmentAccessService>(access),
      stub<ProblemAttachmentRepository>(attachments),
    );
  });

  it('returns the stored file of the attachment', async () => {
    attachments.findFile.mockResolvedValue(file);

    await expect(useCase.execute(input)).resolves.toEqual(file);
  });

  it('looks the file up inside the requested problem', async () => {
    attachments.findFile.mockResolvedValue(file);

    await useCase.execute(input);

    expect(attachments.findFile.mock.calls).toEqual([['problem-1', 'attachment-1']]);
  });

  it('rejects an attachment that does not exist', async () => {
    attachments.findFile.mockResolvedValue(null);

    await expect(useCase.execute(input)).rejects.toThrow(
      new NotFoundError('Anexo não encontrado.'),
    );
  });

  it('does not read the file when the member cannot access the problem', async () => {
    access.assertMemberCanAccessProblem.mockRejectedValue(new Error('forbidden'));

    await expect(useCase.execute(input)).rejects.toThrow('forbidden');
    expect(attachments.findFile).not.toHaveBeenCalled();
  });
});
