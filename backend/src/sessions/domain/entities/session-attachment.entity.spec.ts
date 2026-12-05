import { getMetadataArgsStorage } from 'typeorm';
import { User } from '@/users/domain/entities/user.entity';
import { AttachmentCategory } from '../enums/attachment-category.enum';
import { InvalidAttachmentError } from '../errors/invalid-attachment.error';
import { Session } from './session.entity';
import {
  MAX_ATTACHMENT_BYTES,
  normalizeFileName,
  SessionAttachment,
} from './session-attachment.entity';

const pdf = (size = 64) => Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(size)]);

const upload = (
  content: Buffer,
  fileName = 'Relatório Final.pdf',
  category: AttachmentCategory = AttachmentCategory.SESSION_ATTACHMENT,
) =>
  SessionAttachment.fromUpload({
    sessionId: 'session-1',
    uploadedBy: 'student-1',
    fileName,
    content,
    category,
  });

describe('SessionAttachment (Domain)', () => {
  it('resolves its TypeORM relation targets', () => {
    const relations = getMetadataArgsStorage()
      .relations.filter((relation) => relation.target === SessionAttachment)
      .map(({ propertyName, type }) => [propertyName, (type as () => unknown)()] as const);

    expect(relations).toEqual([
      ['session', Session],
      ['uploader', User],
    ]);
  });

  it('keeps the metadata of an accepted PDF', () => {
    const attachment = upload(pdf(), 'Relatório Final.pdf', AttachmentCategory.TABLE_REPORT);

    expect(attachment).toMatchObject({
      sessionId: 'session-1',
      uploadedBy: 'student-1',
      fileName: 'Relatório Final.pdf',
      mimeType: 'application/pdf',
      sizeBytes: pdf().length,
      category: AttachmentCategory.TABLE_REPORT,
    });
  });

  it.each(['INVALID_CATEGORY', '', undefined])('rejects invalid category %j', (category) => {
    expect(() =>
      SessionAttachment.fromUpload({
        sessionId: 'session-1',
        uploadedBy: 'student-1',
        fileName: 'Relatório Final.pdf',
        content: pdf(),
        category: category as unknown as AttachmentCategory,
      }),
    ).toThrow(new InvalidAttachmentError('Categoria de anexo inválida.'));
  });

  it('does not infer the category from the file name', () => {
    const attachment = upload(
      pdf(),
      'Relatorio_Mesa_Final.pdf',
      AttachmentCategory.SESSION_ATTACHMENT,
    );

    expect(attachment.category).toBe(AttachmentCategory.SESSION_ATTACHMENT);
  });

  it('rejects a non-PDF file even when its name ends with .pdf', () => {
    expect(() => upload(Buffer.from('PK\u0003\u0004 docx'), 'trabalho.pdf')).toThrow(
      new InvalidAttachmentError('Envie um arquivo PDF.'),
    );
  });

  it('rejects an empty file', () => {
    expect(() => upload(Buffer.alloc(0))).toThrow('O arquivo enviado está vazio.');
  });

  describe('size limit', () => {
    const limit = Buffer.concat([pdf(0), Buffer.alloc(MAX_ATTACHMENT_BYTES - pdf(0).length)]);

    it('accepts a file of exactly 10 MB', () => {
      expect(upload(limit).sizeBytes).toBe(MAX_ATTACHMENT_BYTES);
    });

    it('rejects a file one byte above 10 MB', () => {
      expect(() => upload(Buffer.concat([limit, Buffer.alloc(1)]))).toThrow(
        'O arquivo deve ter no máximo 10 MB.',
      );
    });
  });
});

describe('normalizeFileName', () => {
  it('removes unsafe path characters from the name', () => {
    expect(normalizeFileName('C:\\Users\\ana\\"Pesquisa"\u0007 base.pdf')).toBe(
      'Pesquisa base.pdf',
    );
  });

  it.each([
    ['relatorio', 'relatorio.pdf'],
    ['RELATORIO.PDF', 'RELATORIO.pdf'],
  ])('normalizes the extension of %j to lowercase .pdf', (input, expected) => {
    expect(normalizeFileName(input)).toBe(expected);
  });

  it('falls back to a default name when none is given', () => {
    expect(normalizeFileName(undefined)).toBe('documento.pdf');
  });

  it('keeps the name within 255 characters', () => {
    expect(normalizeFileName(`${'a'.repeat(400)}.pdf`)).toHaveLength(255);
  });
});
