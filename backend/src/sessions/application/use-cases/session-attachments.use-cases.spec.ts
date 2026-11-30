import {
  ForbiddenError,
  InvalidRequestError,
  NotFoundError,
} from '@/shared/errors/application.error';
import { UserType } from '@/users/domain/enums/user-type.enum';
import { AttachmentCategory } from '../../domain/enums/attachment-category.enum';
import { InvalidAttachmentError } from '../../domain/errors/invalid-attachment.error';
import type { SessionAttachmentRepository } from '../../domain/repositories/session-attachment.repository';
import { SessionRole } from '../../domain/enums/session-role.enum';
import type { SessionRoleRepository } from '../../domain/repositories/session-role.repository';
import type { SessionAccessService } from '../services/session-access.service';
import { DownloadSessionAttachmentUseCase } from './download-session-attachment.use-case';
import { ListSessionAttachmentsUseCase } from './list-session-attachments.use-case';
import { UploadSessionAttachmentUseCase } from './upload-session-attachment.use-case';

const student = { id: 'student-1', type: UserType.STUDENT };
const pdf = Buffer.from('%PDF-1.7\nconteudo');

describe('Session attachment use cases', () => {
  let access: jest.Mocked<Pick<SessionAccessService, 'assertMemberCanAccessSession'>>;
  let attachments: jest.Mocked<SessionAttachmentRepository>;
  let roles: jest.Mocked<Pick<SessionRoleRepository, 'list'>>;

  beforeEach(() => {
    access = { assertMemberCanAccessSession: jest.fn().mockResolvedValue({ roomId: 'room-1' }) };
    attachments = {
      create: jest
        .fn()
        .mockImplementation((attachment) => Promise.resolve({ id: 'a1', ...attachment })),
      listBySession: jest.fn().mockResolvedValue([]),
      listTableReportsByProblem: jest.fn().mockResolvedValue([]),
      findFile: jest.fn(),
      findDetails: jest.fn(),
      delete: jest.fn(),
    };
    roles = { list: jest.fn().mockResolvedValue([]) };
  });

  const asAccess = () => access as unknown as SessionAccessService;
  const asRoles = () => roles as unknown as SessionRoleRepository;

  describe('UploadSessionAttachmentUseCase', () => {
    const upload = (
      content: Buffer | undefined,
      category: AttachmentCategory | null = AttachmentCategory.SESSION_ATTACHMENT,
    ) =>
      new UploadSessionAttachmentUseCase(asAccess(), attachments, asRoles()).execute({
        sessionId: 'session-1',
        member: student,
        fileName: 'Pesquisa.pdf',
        content,
        category: category ?? undefined,
      });

    it('stores a PDF sent by a member as its uploader with explicit category', async () => {
      roles.list.mockResolvedValue([
        {
          studentId: student.id,
          name: 'Ana Souza',
          role: SessionRole.TABLE_SECRETARY,
          roleScore: 5,
        },
      ]);
      await upload(pdf, AttachmentCategory.TABLE_REPORT);

      expect(access.assertMemberCanAccessSession).toHaveBeenCalledWith('session-1', student);
      expect(attachments.create).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: 'session-1',
          uploadedBy: 'student-1',
          fileName: 'Pesquisa.pdf',
          category: AttachmentCategory.TABLE_REPORT,
        }),
      );
    });

    it('refuses a table report from a member without the table secretary role', async () => {
      await expect(upload(pdf, AttachmentCategory.TABLE_REPORT)).rejects.toThrow(ForbiddenError);
      expect(attachments.create).not.toHaveBeenCalled();
    });

    it('propagates persistence failure when saving attachment fails', async () => {
      attachments.create.mockRejectedValue(new Error('DB write error'));

      await expect(upload(pdf)).rejects.toThrow('DB write error');
    });

    it('rejects when category is missing or invalid', async () => {
      await expect(upload(pdf, null)).rejects.toThrow(
        new InvalidRequestError('A categoria deve ser "RELATORIO_MESA" ou "ANEXO_SESSAO".'),
      );
      expect(attachments.create).not.toHaveBeenCalled();
    });

    it('asks for the file when none was sent', async () => {
      await expect(upload(undefined)).rejects.toBeInstanceOf(InvalidRequestError);
      expect(attachments.create).not.toHaveBeenCalled();
    });

    it('refuses a file that is not a PDF', async () => {
      await expect(upload(Buffer.from('não é pdf'))).rejects.toBeInstanceOf(InvalidAttachmentError);
    });

    it('checks membership before validating category or reading the file', async () => {
      access.assertMemberCanAccessSession.mockRejectedValue(new ForbiddenError('negado'));

      await expect(upload(pdf, null)).rejects.toBeInstanceOf(ForbiddenError);
      expect(attachments.create).not.toHaveBeenCalled();
    });
  });

  it('lists the attachments of the session for a member preserving category', async () => {
    const listed = [
      {
        id: 'a1',
        fileName: 'Relatorio.pdf',
        mimeType: 'application/pdf',
        sizeBytes: pdf.length,
        category: AttachmentCategory.TABLE_REPORT,
        uploader: { id: 'student-1', name: 'Ana Souza' },
        createdAt: new Date('2026-10-01T12:00:00Z'),
      },
    ];
    attachments.listBySession.mockResolvedValue(listed);

    const result = await new ListSessionAttachmentsUseCase(asAccess(), attachments).execute({
      sessionId: 'session-1',
      member: student,
    });

    expect(attachments.listBySession).toHaveBeenCalledWith('session-1');
    expect(result).toEqual(listed);
  });

  describe('DownloadSessionAttachmentUseCase', () => {
    const download = () =>
      new DownloadSessionAttachmentUseCase(asAccess(), attachments).execute({
        sessionId: 'session-1',
        attachmentId: 'a1',
        member: student,
      });

    it('returns the file of the session', async () => {
      attachments.findFile.mockResolvedValue({
        fileName: 'Pesquisa.pdf',
        mimeType: 'application/pdf',
        content: pdf,
      });

      await expect(download()).resolves.toMatchObject({ fileName: 'Pesquisa.pdf' });
      expect(attachments.findFile).toHaveBeenCalledWith('session-1', 'a1');
    });

    it('answers not found for an attachment of another session', async () => {
      attachments.findFile.mockResolvedValue(null);

      await expect(download()).rejects.toThrow(new NotFoundError('Anexo não encontrado.'));
    });
  });
});
