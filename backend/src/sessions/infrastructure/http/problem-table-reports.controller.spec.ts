import { stub } from '@/shared/testing/stub';
import { UserType } from '@/users/domain/enums/user-type.enum';
import type { ListProblemTableReportsUseCase } from '../../application/use-cases/list-problem-table-reports.use-case';
import { ProblemTableReportsController } from './problem-table-reports.controller';

describe('ProblemTableReportsController', () => {
  const member = { id: 'tutor-1', type: UserType.TUTOR };
  const report = {
    id: 'report-1',
    fileName: 'mesa.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 512,
    uploader: { id: 'tutor-1', name: 'Carlos' },
    createdAt: new Date('2026-10-14T12:00:00.000Z'),
    session: { id: 'session-1', title: 'Abertura', date: '2026-10-14', orderIndex: 1 },
  };
  let listTableReports: { execute: jest.Mock };
  let controller: ProblemTableReportsController;

  beforeEach(() => {
    listTableReports = { execute: jest.fn() };
    controller = new ProblemTableReportsController(
      stub<ListProblemTableReportsUseCase>(listTableReports),
    );
  });

  it('maps every table report to the response format', async () => {
    listTableReports.execute.mockResolvedValue([report]);

    await expect(controller.list('room-1', 'problem-1', member)).resolves.toEqual([
      {
        id: 'report-1',
        nomeArquivo: 'mesa.pdf',
        tipo: 'application/pdf',
        tamanho: 512,
        categoria: 'RELATORIO_MESA',
        enviadoPor: { id: 'tutor-1', nome: 'Carlos' },
        enviadoEm: report.createdAt,
        sessao: { id: 'session-1', titulo: 'Abertura', data: '14-10-2026', ordem: 1 },
        urlDownload: '/sessoes/session-1/anexos/report-1',
      },
    ]);
  });

  it('lists the reports of the problem on behalf of the authenticated member', async () => {
    listTableReports.execute.mockResolvedValue([]);

    await controller.list('room-1', 'problem-1', member);

    expect(listTableReports.execute.mock.calls).toEqual([
      [{ roomId: 'room-1', problemId: 'problem-1', member }],
    ]);
  });

  it('returns an empty list when the problem has no table reports', async () => {
    listTableReports.execute.mockResolvedValue([]);

    await expect(controller.list('room-1', 'problem-1', member)).resolves.toEqual([]);
  });
});
