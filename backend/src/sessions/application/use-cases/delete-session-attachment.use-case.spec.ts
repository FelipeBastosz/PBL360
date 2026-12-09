import { ForbiddenError, NotFoundError } from '@/shared/errors/application.error';
import { UserType } from '@/users/domain/enums/user-type.enum';
import { AttachmentCategory } from '../../domain/enums/attachment-category.enum';
import { SessionRole } from '../../domain/enums/session-role.enum';
import type { SessionAttachmentRepository } from '../../domain/repositories/session-attachment.repository';
import type { SessionRoleRepository } from '../../domain/repositories/session-role.repository';
import type { SessionAccessService } from '../services/session-access.service';
import { DeleteSessionAttachmentUseCase } from './delete-session-attachment.use-case';

const student = { id: 'student-1', type: UserType.STUDENT };
const tutor = { id: 'tutor-1', type: UserType.TUTOR };

describe('DeleteSessionAttachmentUseCase', () => {
  let access: jest.Mocked<Pick<SessionAccessService, 'assertMemberCanAccessSession'>>;
  let attachments: jest.Mocked<Pick<SessionAttachmentRepository, 'findDetails' | 'delete'>>;
  let roles: jest.Mocked<Pick<SessionRoleRepository, 'list'>>;

  beforeEach(() => {
    access = { assertMemberCanAccessSession: jest.fn().mockResolvedValue({ roomId: 'room-1' }) };
    attachments = {
      findDetails: jest.fn().mockResolvedValue({
        uploadedBy: 'student-1',
        category: AttachmentCategory.SESSION_ATTACHMENT,
      }),
      delete: jest.fn().mockResolvedValue(undefined),
    };
    roles = { list: jest.fn().mockResolvedValue([]) };
  });

  const remove = (member: { id: string; type: UserType }) =>
    new DeleteSessionAttachmentUseCase(
      access as unknown as SessionAccessService,
      attachments as unknown as SessionAttachmentRepository,
      roles as unknown as SessionRoleRepository,
    ).execute({ sessionId: 'session-1', attachmentId: 'a1', member });

  it('lets a student delete an attachment they sent', async () => {
    await expect(remove(student)).resolves.toBeUndefined();

    expect(access.assertMemberCanAccessSession).toHaveBeenCalledWith('session-1', student);
    expect(attachments.findDetails).toHaveBeenCalledWith('session-1', 'a1');
    expect(attachments.delete.mock.calls).toEqual([['a1']]);
  });

  it('keeps a student from deleting an attachment sent by someone else', async () => {
    attachments.findDetails.mockResolvedValue({
      uploadedBy: 'student-2',
      category: AttachmentCategory.SESSION_ATTACHMENT,
    });

    await expect(remove(student)).rejects.toThrow(
      new ForbiddenError('Você só pode excluir os anexos que você enviou.'),
    );
    expect(attachments.delete).not.toHaveBeenCalled();
  });

  it('lets a tutor delete an attachment sent by anyone', async () => {
    await expect(remove(tutor)).resolves.toBeUndefined();

    expect(attachments.delete.mock.calls).toEqual([['a1']]);
  });

  it('allows only the assigned table secretary to delete a table report', async () => {
    attachments.findDetails.mockResolvedValue({
      uploadedBy: 'student-2',
      category: AttachmentCategory.TABLE_REPORT,
    });
    await expect(remove(student)).rejects.toThrow(ForbiddenError);
    expect(attachments.delete).not.toHaveBeenCalled();

    roles.list.mockResolvedValue([
      {
        studentId: student.id,
        name: 'Student',
        role: SessionRole.TABLE_SECRETARY,
        roleScore: null,
      },
    ]);
    await remove(student);
    expect(attachments.delete).toHaveBeenCalledWith('a1');
  });

  it('answers not found for an attachment of another session', async () => {
    attachments.findDetails.mockResolvedValue(null);

    await expect(remove(tutor)).rejects.toThrow(new NotFoundError('Anexo não encontrado.'));
    expect(attachments.delete).not.toHaveBeenCalled();
  });

  it('checks membership before looking for the attachment', async () => {
    access.assertMemberCanAccessSession.mockRejectedValue(new ForbiddenError('negado'));

    await expect(remove(student)).rejects.toBeInstanceOf(ForbiddenError);
    expect(attachments.findDetails).not.toHaveBeenCalled();
  });
});
