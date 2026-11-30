import { ForbiddenError, NotFoundError } from '@/shared/errors/application.error';
import { UserType } from '@/users/domain/enums/user-type.enum';
import type { ProblemAttachmentRepository } from '../../domain/repositories/problem-attachment.repository';
import type { ProblemAttachmentAccessService } from '../services/problem-attachment-access.service';
import { DeleteProblemAttachmentUseCase } from './delete-problem-attachment.use-case';
import { DownloadProblemAttachmentUseCase } from './download-problem-attachment.use-case';
import { ListProblemAttachmentsUseCase } from './list-problem-attachments.use-case';
import { UploadProblemAttachmentUseCase } from './upload-problem-attachment.use-case';

const member = { id: 'student-1', type: UserType.STUDENT };
const pdf = Buffer.from('%PDF-1.7\ncontent');

describe('Problem attachment use cases', () => {
  let access: jest.Mocked<Pick<ProblemAttachmentAccessService, 'assertMemberCanAccessProblem'>>;
  let attachments: jest.Mocked<ProblemAttachmentRepository>;

  beforeEach(() => {
    access = { assertMemberCanAccessProblem: jest.fn().mockResolvedValue(undefined) };
    attachments = {
      create: jest.fn(),
      listByProblem: jest.fn().mockResolvedValue([]),
      findFile: jest.fn(),
      findUploader: jest.fn(),
      delete: jest.fn(),
    };
  });

  const asAccess = () => access as unknown as ProblemAttachmentAccessService;

  it('persists the PDF under its problem and records its author', async () => {
    attachments.create.mockResolvedValue({
      id: 'attachment-1',
      fileName: 'Material.pdf',
      mimeType: 'application/pdf',
      sizeBytes: pdf.length,
      uploader: { id: member.id, name: 'Aluno' },
      createdAt: new Date(),
    });

    await new UploadProblemAttachmentUseCase(asAccess(), attachments).execute({
      roomId: 'room-1',
      problemId: 'problem-1',
      member,
      fileName: 'Material.pdf',
      content: pdf,
    });

    expect(access.assertMemberCanAccessProblem).toHaveBeenCalledWith('room-1', 'problem-1', member);
    expect(attachments.create).toHaveBeenCalledWith(
      expect.objectContaining({ problemId: 'problem-1', uploadedBy: member.id }),
    );
  });

  it('propagates storage failures without reporting a successful upload', async () => {
    attachments.create.mockRejectedValue(new Error('database write failed'));
    const upload = new UploadProblemAttachmentUseCase(asAccess(), attachments);

    await expect(
      upload.execute({
        roomId: 'room-1',
        problemId: 'problem-1',
        member,
        fileName: 'Material.pdf',
        content: pdf,
      }),
    ).rejects.toThrow('database write failed');
  });

  it('does not store missing or non-PDF files', async () => {
    const upload = new UploadProblemAttachmentUseCase(asAccess(), attachments);
    const base = { roomId: 'room-1', problemId: 'problem-1', member, fileName: 'arquivo.pdf' };

    await expect(upload.execute({ ...base, content: undefined })).rejects.toThrow(
      'Envie um arquivo PDF',
    );
    await expect(upload.execute({ ...base, content: Buffer.from('not pdf') })).rejects.toThrow(
      'Envie um arquivo PDF.',
    );
    expect(attachments.create).not.toHaveBeenCalled();
  });

  it('authorizes before listing and restricts attachment lookup to its problem', async () => {
    attachments.findFile.mockResolvedValue(null);
    await new ListProblemAttachmentsUseCase(asAccess(), attachments).execute({
      roomId: 'room-1',
      problemId: 'problem-1',
      member,
    });

    await expect(
      new DownloadProblemAttachmentUseCase(asAccess(), attachments).execute({
        roomId: 'room-1',
        problemId: 'problem-2',
        attachmentId: 'attachment-1',
        member,
      }),
    ).rejects.toThrow(new NotFoundError('Anexo não encontrado.'));
    expect(attachments.findFile).toHaveBeenCalledWith('problem-2', 'attachment-1');
  });

  it('allows tutors to delete any file and students to delete only their own', async () => {
    attachments.findUploader.mockResolvedValue('student-2');
    const deleteAttachment = new DeleteProblemAttachmentUseCase(asAccess(), attachments);
    const input = {
      roomId: 'room-1',
      problemId: 'problem-1',
      attachmentId: 'attachment-1',
      member,
    };

    await expect(deleteAttachment.execute(input)).rejects.toThrow(ForbiddenError);
    expect(attachments.delete).not.toHaveBeenCalled();

    attachments.findUploader.mockResolvedValue(member.id);
    await deleteAttachment.execute(input);
    expect(attachments.delete).toHaveBeenCalledWith('problem-1', 'attachment-1');
  });
});
