import { PgSessionAttachmentRepository } from './pg-session-attachment.repository';
import { ConflictError } from '@/shared/errors/application.error';
import type { EntityManager } from 'typeorm';
import { AttachmentCategory } from '../../domain/enums/attachment-category.enum';

import { stub } from '@/shared/testing/stub';
const transactionFor = (query: jest.Mock) =>
  jest.fn((callback: (manager: EntityManager) => Promise<unknown>) =>
    callback({ query } as unknown as EntityManager),
  );

describe('PgSessionAttachmentRepository', () => {
  it('creates and lists attachment summaries with numeric sizes', async () => {
    const row = {
      id: 'attachment-1',
      fileName: 'relatorio.pdf',
      mimeType: 'application/pdf',
      sizeBytes: '128',
      category: AttachmentCategory.TABLE_REPORT,
      uploaderId: 'teacher-1',
      uploaderName: 'Docente',
      createdAt: new Date(),
    };
    const query = jest.fn().mockResolvedValueOnce([row]);
    const managerQuery = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([row]);
    const transaction = transactionFor(managerQuery);
    const repository = new PgSessionAttachmentRepository(
      stub({
        query,
        manager: { transaction },
      }),
    );
    const attachment = {
      sessionId: 'session-1',
      uploadedBy: 'teacher-1',
      fileName: 'relatorio.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 128,
      category: AttachmentCategory.TABLE_REPORT,
      content: Buffer.from('pdf'),
    };

    await expect(repository.create(stub(attachment))).resolves.toEqual({
      id: 'attachment-1',
      fileName: 'relatorio.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 128,
      category: AttachmentCategory.TABLE_REPORT,
      uploader: { id: 'teacher-1', name: 'Docente' },
      createdAt: row.createdAt,
    });
    await expect(repository.listBySession('session-1')).resolves.toMatchObject([
      { id: 'attachment-1', sizeBytes: 128 },
    ]);
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringMatching(/\b(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i),
      ['session-1'],
    );
    expect(managerQuery).toHaveBeenNthCalledWith(
      1,
      'SELECT id FROM sessions WHERE id = $1 FOR UPDATE;',
      ['session-1'],
    );
    expect(managerQuery).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('SELECT id FROM session_attachments'),
      ['session-1', AttachmentCategory.TABLE_REPORT],
    );
    expect(managerQuery).toHaveBeenNthCalledWith(
      3,
      expect.stringMatching(/\b(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i),
      [
        'session-1',
        'teacher-1',
        'relatorio.pdf',
        'application/pdf',
        128,
        AttachmentCategory.TABLE_REPORT,
        attachment.content,
      ],
    );
  });

  it('rejects insert without a returned row', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const repository = new PgSessionAttachmentRepository(
      stub({
        manager: { transaction: transactionFor(query) },
      }),
    );
    await expect(repository.create(stub({}))).rejects.toThrow(
      'Failed to persist session attachment.',
    );
  });

  it('rejects a second table report for the same session', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'existing' }]);
    const repository = new PgSessionAttachmentRepository(
      stub({
        manager: { transaction: transactionFor(query) },
      }),
    );

    await expect(
      repository.create(
        stub({
          sessionId: 'session-1',
          category: AttachmentCategory.TABLE_REPORT,
        }),
      ),
    ).rejects.toThrow(new ConflictError('Esta sessão já possui um relatório de mesa.'));
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('finds file content and uploader, returning null when missing, and deletes by id', async () => {
    const content = Buffer.from('pdf');
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ fileName: 'doc.pdf', mimeType: 'application/pdf', content }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { uploadedBy: 'teacher-1', category: AttachmentCategory.TABLE_REPORT },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const repository = new PgSessionAttachmentRepository(stub({ query }));

    await expect(repository.findFile('session-1', 'attachment-1')).resolves.toEqual({
      fileName: 'doc.pdf',
      mimeType: 'application/pdf',
      content,
    });
    await expect(repository.findFile('session-1', 'missing')).resolves.toBeNull();
    await expect(repository.findDetails('session-1', 'attachment-1')).resolves.toEqual({
      uploadedBy: 'teacher-1',
      category: AttachmentCategory.TABLE_REPORT,
    });
    await expect(repository.findDetails('session-1', 'missing')).resolves.toBeNull();
    await repository.delete('attachment-1');
    expect(query).toHaveBeenNthCalledWith(
      5,
      expect.stringMatching(/\b(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i),
      ['attachment-1'],
    );
  });

  it('lists the table reports of a problem with their session data', async () => {
    const createdAt = new Date('2026-10-14T12:00:00.000Z');
    const query = jest.fn().mockResolvedValue([
      {
        id: 'report-1',
        fileName: 'mesa.pdf',
        mimeType: 'application/pdf',
        sizeBytes: '256',
        category: AttachmentCategory.TABLE_REPORT,
        uploaderId: 'teacher-1',
        uploaderName: 'Docente',
        createdAt,
        sessionId: 'session-1',
        sessionTitle: 'Abertura',
        sessionDate: '2026-10-14',
        sessionOrderIndex: '1',
      },
    ]);
    const repository = new PgSessionAttachmentRepository(stub({ query }));

    await expect(repository.listTableReportsByProblem('room-1', 'problem-1')).resolves.toEqual([
      {
        id: 'report-1',
        fileName: 'mesa.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 256,
        category: AttachmentCategory.TABLE_REPORT,
        uploader: { id: 'teacher-1', name: 'Docente' },
        createdAt,
        session: { id: 'session-1', title: 'Abertura', date: '2026-10-14', orderIndex: 1 },
      },
    ]);
    expect(query).toHaveBeenCalledWith(expect.any(String), [
      'problem-1',
      'room-1',
      AttachmentCategory.TABLE_REPORT,
    ]);
  });
});
