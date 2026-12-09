import type { RoomAccessService } from '@/rooms/application/services/room-access.service';
import type { ProblemRepository } from '@/problems/domain/repositories/problem.repository';
import type { FeedbackRepository } from '@/feedbacks/domain/repositories/feedback.repository';
import type { GradesRepository } from '../../domain/repositories/grades.repository';
import type { ReportFileGenerator } from '@/report-files/domain/services/report-file-generator';
import {
  ReportFileFormat,
  type ReportFile,
  type ReportTableSection,
} from '@/report-files/domain/report-document';
import { ForbiddenError, NotFoundError } from '@/shared/errors/application.error';
import type { Room } from '@/rooms/domain/entities/room.entity';
import type { Problem } from '@/problems/domain/entities/problem.entity';
import { ExportProblemReportUseCase } from './export-problem-report.use-case';
import type { GetProblemGradesUseCase } from './get-problem-grades.use-case';
import type { GradesResponseDto } from '../dtos/grades-response.dto';

const input = {
  roomId: 'room-1',
  problemId: 'problem-1',
  tutorId: 'tutor-1',
  format: ReportFileFormat.PDF,
};

const room = {
  id: 'room-1',
  name: 'Turma A',
  courseCode: 'MED101',
  semester: '2026.2',
} as Room;
const problem = {
  id: 'problem-1',
  roomId: 'room-1',
  title: 'Problema 1',
  orderIndex: 1,
} as Problem;
const grades = {
  sessoes: [],
  alunos: [],
  mediaTurma: null,
  versoesFormula: { sessao: 1, problema: 1 },
} as GradesResponseDto;
const mockFile: ReportFile = {
  content: Buffer.from('%PDF-1.4 test'),
  fileName: 'relatorio-problema-1-Turma-A.pdf',
  contentType: 'application/pdf',
};

const buildSubject = () => {
  const roomAccess: jest.Mocked<Pick<RoomAccessService, 'assertTutorCanAccessRoom'>> = {
    assertTutorCanAccessRoom: jest.fn().mockResolvedValue(room),
  };
  const problemRepository: jest.Mocked<Pick<ProblemRepository, 'findById'>> = {
    findById: jest.fn().mockResolvedValue(problem),
  };
  const getProblemGrades: jest.Mocked<Pick<GetProblemGradesUseCase, 'execute'>> = {
    execute: jest.fn().mockResolvedValue(grades),
  };
  const feedbackRepository: jest.Mocked<
    Pick<FeedbackRepository, 'findProblemFeedbacksWithDetails'>
  > = {
    findProblemFeedbacksWithDetails: jest.fn().mockResolvedValue([]),
  };
  const gradesRepository: jest.Mocked<Pick<GradesRepository, 'findProblemObservationTags'>> = {
    findProblemObservationTags: jest.fn().mockResolvedValue([]),
  };
  const reportFiles: jest.Mocked<ReportFileGenerator> = {
    generate: jest.fn().mockResolvedValue(mockFile),
  };
  const useCase = new ExportProblemReportUseCase(
    roomAccess as unknown as RoomAccessService,
    problemRepository as unknown as ProblemRepository,
    getProblemGrades as unknown as GetProblemGradesUseCase,
    feedbackRepository as unknown as FeedbackRepository,
    reportFiles,
    gradesRepository as unknown as GradesRepository,
  );
  return {
    useCase,
    roomAccess,
    problemRepository,
    getProblemGrades,
    feedbackRepository,
    gradesRepository,
    reportFiles,
  };
};

describe('ExportProblemReportUseCase', () => {
  let subject: ReturnType<typeof buildSubject>;

  beforeEach(() => {
    subject = buildSubject();
  });

  describe('access checks', () => {
    it('rejects without loading the problem when the tutor has no room permission', async () => {
      const error = new ForbiddenError('Acesso negado.');
      subject.roomAccess.assertTutorCanAccessRoom.mockRejectedValue(error);

      await expect(subject.useCase.execute(input)).rejects.toBe(error);
      expect(subject.roomAccess.assertTutorCanAccessRoom).toHaveBeenCalledWith(
        input.roomId,
        input.tutorId,
      );
      expect(subject.problemRepository.findById).not.toHaveBeenCalled();
    });

    it('throws NotFoundError when problem is not found', async () => {
      subject.problemRepository.findById.mockResolvedValue(null);

      await expect(subject.useCase.execute(input)).rejects.toEqual(
        new NotFoundError('Problema não encontrado na sala informada.'),
      );
    });

    it('throws NotFoundError when problem belongs to a different room', async () => {
      subject.problemRepository.findById.mockResolvedValue({
        ...problem,
        roomId: 'other-room',
      } as Problem);

      await expect(subject.useCase.execute(input)).rejects.toEqual(
        new NotFoundError('Problema não encontrado na sala informada.'),
      );
    });
  });

  describe('report generation', () => {
    it('returns the generated report file for a valid request', async () => {
      const result = await subject.useCase.execute(input);

      expect(result).toBe(mockFile);
      expect(subject.getProblemGrades.execute).toHaveBeenCalledWith({
        roomId: input.roomId,
        problemId: input.problemId,
        tutorId: input.tutorId,
      });
      expect(subject.feedbackRepository.findProblemFeedbacksWithDetails).toHaveBeenCalledWith(
        input.problemId,
      );
      expect(subject.gradesRepository.findProblemObservationTags).toHaveBeenCalledWith(
        input.problemId,
      );
      expect(subject.reportFiles.generate).toHaveBeenCalledWith(
        expect.objectContaining({
          format: ReportFileFormat.PDF,
          title: 'Relatório do problema',
          fileName: 'relatorio-problema-1-Turma A',
          repeatIdentification: true,
          identification: [
            { label: 'Turma', value: 'Turma A' },
            { label: 'Disciplina', value: 'MED101' },
            { label: 'Semestre', value: '2026.2' },
            { label: 'Problema', value: 'Problema 1' },
          ],
        }),
      );
    });

    it.each([false, null])(
      'skips loading feedbacks when mostrarFeedback is %p',
      async (mostrarFeedback) => {
        const result = await subject.useCase.execute({ ...input, mostrarFeedback });

        expect(result).toBe(mockFile);
        expect(subject.feedbackRepository.findProblemFeedbacksWithDetails.mock.calls).toEqual([]);
        expect(subject.gradesRepository.findProblemObservationTags.mock.calls).toEqual([
          [input.problemId],
        ]);
      },
    );

    it.each([false, null])(
      'skips loading marcacoes when mostrarMarcacoes is %p',
      async (mostrarMarcacoes) => {
        const result = await subject.useCase.execute({ ...input, mostrarMarcacoes });

        expect(result).toBe(mockFile);
        expect(subject.gradesRepository.findProblemObservationTags.mock.calls).toEqual([]);
        expect(subject.feedbackRepository.findProblemFeedbacksWithDetails.mock.calls).toEqual([
          [input.problemId],
        ]);
      },
    );

    it('forwards ocultarNomes to document builder when specified', async () => {
      await subject.useCase.execute({ ...input, ocultarNomes: true });

      const document = subject.reportFiles.generate.mock.calls[0]?.[0];
      expect(document?.title).toBe('Relatório do problema');
      const table = document?.sections[0] as ReportTableSection | undefined;
      expect(table?.kind).toBe('table');
      expect(table?.columns[0]).toEqual(expect.objectContaining({ header: 'Matrícula' }));
    });

    it('forwards mostrarPendencias: false to document builder', async () => {
      await subject.useCase.execute({ ...input, mostrarPendencias: false });

      const document = subject.reportFiles.generate.mock.calls[0]?.[0];
      expect(document?.sections.some((s) => s.title === 'Pendências de avaliação')).toBe(false);
    });
  });
});
