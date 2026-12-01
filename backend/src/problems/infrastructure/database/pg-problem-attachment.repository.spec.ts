import type { Repository } from 'typeorm';
import { stub } from '@/shared/testing/stub';
import type { ProblemAttachment } from '../../domain/entities/problem-attachment.entity';
import { PgProblemAttachmentRepository } from './pg-problem-attachment.repository';

describe('PgProblemAttachmentRepository', () => {
  const createdAt = new Date('2026-10-14T12:00:00.000Z');
  const row = {
    id: 'attachment-1',
    fileName: 'enunciado.pdf',
    mimeType: 'application/pdf',
    sizeBytes: '2048',
    uploaderId: 'tutor-1',
    uploaderName: 'Carlos',
    createdAt,
  };
  const summary = {
    id: 'attachment-1',
    fileName: 'enunciado.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 2048,
    uploader: { id: 'tutor-1', name: 'Carlos' },
    createdAt,
  };
  let query: jest.Mock;
  let repository: PgProblemAttachmentRepository;

  beforeEach(() => {
    query = jest.fn();
    repository = new PgProblemAttachmentRepository(stub<Repository<ProblemAttachment>>({ query }));
  });

  describe('create', () => {
    const attachment = stub<ProblemAttachment>({
      problemId: 'problem-1',
      uploadedBy: 'tutor-1',
      fileName: 'enunciado.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 2048,
      content: Buffer.from('pdf'),
    });

    it('returns the summary of the inserted attachment with a numeric size', async () => {
      query.mockResolvedValue([row]);

      await expect(repository.create(attachment)).resolves.toEqual(summary);
    });

    it('inserts the attachment fields in column order', async () => {
      query.mockResolvedValue([row]);

      await repository.create(attachment);

      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO problem_attachments'),
        ['problem-1', 'tutor-1', 'enunciado.pdf', 'application/pdf', 2048, Buffer.from('pdf')],
      );
    });

    it('fails when the insert returns no row', async () => {
      query.mockResolvedValue([]);

      await expect(repository.create(attachment)).rejects.toThrow(
        'Failed to persist problem attachment.',
      );
    });
  });

  describe('listByProblem', () => {
    it('maps every attachment of the problem', async () => {
      query.mockResolvedValue([row, { ...row, id: 'attachment-2', sizeBytes: 10 }]);

      await expect(repository.listByProblem('problem-1')).resolves.toEqual([
        summary,
        { ...summary, id: 'attachment-2', sizeBytes: 10 },
      ]);
      expect(query).toHaveBeenCalledWith(expect.stringContaining('FROM problem_attachments'), [
        'problem-1',
      ]);
    });

    it('returns an empty list when the problem has no attachments', async () => {
      query.mockResolvedValue([]);

      await expect(repository.listByProblem('problem-1')).resolves.toEqual([]);
    });
  });

  describe('findFile', () => {
    it('returns the stored file of the attachment', async () => {
      const file = {
        fileName: 'enunciado.pdf',
        mimeType: 'application/pdf',
        content: Buffer.from('pdf'),
      };
      query.mockResolvedValue([file]);

      await expect(repository.findFile('problem-1', 'attachment-1')).resolves.toEqual(file);
      expect(query).toHaveBeenCalledWith(expect.stringContaining('content'), [
        'problem-1',
        'attachment-1',
      ]);
    });

    it('returns null when the attachment does not exist', async () => {
      query.mockResolvedValue([]);

      await expect(repository.findFile('problem-1', 'missing')).resolves.toBeNull();
    });
  });

  describe('findUploader', () => {
    it('returns the id of the user who uploaded the attachment', async () => {
      query.mockResolvedValue([{ uploadedBy: 'tutor-1' }]);

      await expect(repository.findUploader('problem-1', 'attachment-1')).resolves.toBe('tutor-1');
    });

    it('returns null when the attachment does not exist', async () => {
      query.mockResolvedValue([]);

      await expect(repository.findUploader('problem-1', 'missing')).resolves.toBeNull();
    });
  });

  describe('delete', () => {
    it('deletes the attachment of the problem', async () => {
      query.mockResolvedValue(undefined);

      await expect(repository.delete('problem-1', 'attachment-1')).resolves.toBeUndefined();
      expect(query).toHaveBeenCalledWith(
        'DELETE FROM problem_attachments WHERE problem_id = $1 AND id = $2;',
        ['problem-1', 'attachment-1'],
      );
    });
  });
});
