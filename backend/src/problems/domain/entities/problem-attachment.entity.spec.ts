import { getMetadataArgsStorage } from 'typeorm';
import { resolveRelationType } from '@/shared/testing/typeorm-metadata';
import { User } from '@/users/domain/entities/user.entity';
import { InvalidProblemAttachmentError } from '../errors/invalid-problem-attachment.error';
import { Problem } from './problem.entity';
import {
  MAX_PROBLEM_ATTACHMENT_BYTES,
  PROBLEM_ATTACHMENT_MIME_TYPE,
  ProblemAttachment,
} from './problem-attachment.entity';

const pdf = (size = 64) => Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(size)]);

const upload = (content: Buffer, fileName: string | undefined = 'Enunciado Final.pdf') =>
  ProblemAttachment.fromUpload({
    problemId: 'problem-1',
    uploadedBy: 'tutor-1',
    fileName,
    content,
  });

describe('ProblemAttachment (Domain)', () => {
  describe('fromUpload', () => {
    it('keeps the owner of the upload', () => {
      const attachment = upload(pdf());

      expect([attachment.problemId, attachment.uploadedBy]).toEqual(['problem-1', 'tutor-1']);
    });

    it('stores a PDF with its mime type and size', () => {
      const content = pdf(100);

      const attachment = upload(content);

      expect([attachment.mimeType, attachment.sizeBytes, attachment.content]).toEqual([
        PROBLEM_ATTACHMENT_MIME_TYPE,
        content.length,
        content,
      ]);
    });

    it('normalizes the file name to a PDF name', () => {
      expect(upload(pdf(), 'Enunciado Final.pdf').fileName).toMatch(/\.pdf$/);
    });

    it('gives a PDF name to an upload without file name', () => {
      expect(upload(pdf(), undefined).fileName).toMatch(/\.pdf$/);
    });

    it('rejects an empty file', () => {
      expect(() => upload(Buffer.alloc(0))).toThrow(
        new InvalidProblemAttachmentError('O arquivo enviado está vazio.'),
      );
    });

    it('rejects a file above the size limit', () => {
      expect(() => upload(pdf(MAX_PROBLEM_ATTACHMENT_BYTES))).toThrow(
        new InvalidProblemAttachmentError('O arquivo deve ter no máximo 10 MB.'),
      );
    });

    it('rejects a file that is not a PDF', () => {
      expect(() => upload(Buffer.from('not a pdf'))).toThrow(
        new InvalidProblemAttachmentError('Envie um arquivo PDF.'),
      );
    });
  });

  it('resolves its TypeORM relation targets', () => {
    const targets = getMetadataArgsStorage()
      .relations.filter((relation) => relation.target === ProblemAttachment)
      .map(resolveRelationType);

    expect(targets).toEqual([Problem, User]);
  });
});
