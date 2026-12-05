import { Test } from '@nestjs/testing';
import { ReportFileFormat } from './domain/report-document';
import {
  REPORT_FILE_GENERATOR,
  type ReportFileGenerator,
} from './domain/services/report-file-generator';
import {
  classReportDocument,
  problemReportDocument,
  sessionReportDocument,
} from './testing/report-document-fixtures';
import { ReportFilesModule } from './report-files.module';

describe('ReportFilesModule', () => {
  let generator: ReportFileGenerator;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [ReportFilesModule] }).compile();
    generator = moduleRef.get<ReportFileGenerator>(REPORT_FILE_GENERATOR);
  });

  describe.each([
    { buildDocument: sessionReportDocument, baseName: 'relatório-sessão-abertura' },
    { buildDocument: problemReportDocument, baseName: 'relatorio-problema-1' },
    { buildDocument: classReportDocument, baseName: 'relatorio-final-turma-a' },
  ])('when exporting the report $baseName', ({ buildDocument, baseName }) => {
    it('exports it as a PDF file', async () => {
      const pdf = await generator.generate(buildDocument(ReportFileFormat.PDF));

      expect(pdf.fileName).toBe(`${baseName}.pdf`);
      expect(pdf.content.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    }, 30000);

    it('exports it as a spreadsheet file', async () => {
      const xlsx = await generator.generate(buildDocument(ReportFileFormat.XLSX));

      expect(xlsx.fileName).toBe(`${baseName}.xlsx`);
      expect(xlsx.content.subarray(0, 2).toString('latin1')).toBe('PK');
    }, 30000);
  });
});
