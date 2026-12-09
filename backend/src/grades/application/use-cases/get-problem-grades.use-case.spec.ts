import type { RoomAccessService } from '@/rooms/application/services/room-access.service';
import { ForbiddenError, NotFoundError } from '@/shared/errors/application.error';
import type {
  GradesRepository,
  ProblemGradeData,
} from '../../domain/repositories/grades.repository';
import { GetProblemGradesUseCase } from './get-problem-grades.use-case';

const input = {
  roomId: 'room-1',
  problemId: 'problem-1',
  tutorId: 'tutor-1',
};

const emptyData: ProblemGradeData = {
  sessions: [],
  students: [],
  formulas: [],
  scores: [],
  attendances: [],
  roles: [],
  criteria: [],
  selfScores: [],
  peerScores: [],
  pokerScores: [],
};

describe('GetProblemGradesUseCase', () => {
  let useCase: GetProblemGradesUseCase;
  let gradesRepository: jest.Mocked<GradesRepository>;
  let roomAccess: jest.Mocked<Pick<RoomAccessService, 'assertTutorCanAccessRoom'>>;

  beforeEach(() => {
    gradesRepository = {
      findProblem: jest.fn(),
      findProblemData: jest.fn().mockResolvedValue(emptyData),
      findFormulaComponents: jest.fn().mockResolvedValue([]),
      saveGrades: jest.fn().mockResolvedValue(undefined),
      findProblemObservationTags: jest.fn(),
      findStudentSessionDetails: jest.fn().mockResolvedValue([]),
    };
    roomAccess = {
      assertTutorCanAccessRoom: jest.fn().mockResolvedValue(undefined),
    };

    useCase = new GetProblemGradesUseCase(
      gradesRepository,
      roomAccess as unknown as RoomAccessService,
    );
  });

  describe('access checks', () => {
    it('checks room access before reading the problem', async () => {
      const error = new ForbiddenError('Acesso negado.');
      roomAccess.assertTutorCanAccessRoom.mockRejectedValue(error);

      await expect(useCase.execute(input)).rejects.toBe(error);
      expect(roomAccess.assertTutorCanAccessRoom).toHaveBeenCalledWith(input.roomId, input.tutorId);
      expect(gradesRepository.findProblem).not.toHaveBeenCalled();
    });

    it('throws when the problem does not belong to the room', async () => {
      gradesRepository.findProblem.mockResolvedValue(null);

      await expect(useCase.execute(input)).rejects.toEqual(
        new NotFoundError('Problema não encontrado na sala informada.'),
      );
      expect(gradesRepository.findProblem).toHaveBeenCalledWith(input.problemId, input.roomId);
    });
  });

  it('persists the grades calculated with the default formulas', async () => {
    gradesRepository.findProblem.mockResolvedValue({
      id: input.problemId,
    });
    gradesRepository.findProblemData.mockResolvedValue({
      ...emptyData,
      sessions: [{ id: 'session-1', date: '2026-10-02' }],
      students: [{ id: 'student-1', name: 'Ana Souza', matricula: '20260001' }],
      scores: [
        {
          session_id: 'session-1',
          student_id: 'student-1',
          criterion_id: 'criterion-1',
          score: 8.5,
        },
      ],
      criteria: [{ id: 'criterion-1', session_id: 'session-1', weight: 1 }],
    });

    const result = await useCase.execute(input);

    expect(result.alunos[0]).toMatchObject({
      alunoId: 'student-1',
      notaFinal: 8.5,
      sessoes: [{ sessaoId: 'session-1', nota: 8.5, situacao: 'AVALIADA', modalidade: 'TUTOR' }],
    });
    expect(result.mediaTurma).toBe(8.5);
    expect(gradesRepository.findProblemData).toHaveBeenCalledWith(input.roomId, input.problemId);
    expect(gradesRepository.findFormulaComponents).toHaveBeenCalledWith([]);
    expect(gradesRepository.saveGrades).toHaveBeenCalledWith(input.problemId, {
      sessionRows: [
        {
          session_id: 'session-1',
          student_id: 'student-1',
          grade: 8.5,
          situation: 'AVALIADA',
          formula_version: 1,
        },
      ],
      problemRows: [
        {
          student_id: 'student-1',
          grade: 8.5,
          formula_version: 1,
        },
      ],
    });
  });

  describe('response mapping', () => {
    it('returns the standardized session grades alongside the rounded response', async () => {
      gradesRepository.findProblem.mockResolvedValue({ id: input.problemId });
      gradesRepository.findProblemData.mockResolvedValue({
        ...emptyData,
        sessions: [{ id: 'session-1', date: '2026-10-02' }],
        students: [{ id: 'student-1', name: 'Ana Souza', matricula: '20260001' }],
        scores: [
          { session_id: 'session-1', student_id: 'student-1', criterion_id: 'c1', score: 7.66 },
        ],
        criteria: [{ id: 'c1', session_id: 'session-1', weight: 1 }],
      });

      const result = await useCase.executeWithSessionGrades(input);

      expect(result.response.alunos[0]?.sessoes[0]?.nota).toBe(7.7);
      expect(result.sessionGrades).toEqual([
        expect.objectContaining({ session_id: 'session-1', student_id: 'student-1', grade: 7.7 }),
      ]);
    });

    it('uses the versions from active formulas', async () => {
      gradesRepository.findProblem.mockResolvedValue({ id: input.problemId });
      gradesRepository.findProblemData.mockResolvedValue({
        ...emptyData,
        sessions: [{ id: 'session-1', date: '2026-10-02' }],
        formulas: [
          { id: 'formula-session', scope: 'SESSAO', session_id: 'session-1', version: 3 },
          { id: 'formula-problem', scope: 'PROBLEMA', version: 4 },
        ],
      });

      const result = await useCase.execute(input);

      expect(result.versoesFormula).toEqual({ sessao: 3, problema: 4 });
      expect(gradesRepository.findFormulaComponents).toHaveBeenCalledWith([
        'formula-session',
        'formula-problem',
      ]);
    });

    it('maps custom session titles to every session label field of the response', async () => {
      gradesRepository.findProblem.mockResolvedValue({ id: input.problemId });
      gradesRepository.findProblemData.mockResolvedValue({
        ...emptyData,
        sessions: [
          { id: 'sess-1', title: 'Sessão 1', date: '2026-10-06', order_index: 1 },
          { id: 'sess-4', title: 'Sessão 4', date: '2026-10-12', order_index: 4 },
        ],
      });

      const result = await useCase.execute(input);

      expect(result.sessoes).toEqual([
        {
          id: 'sess-1',
          rotulo: 'Sessão 1',
          title: 'Sessão 1',
          nome: 'Sessão 1',
          data: '06-10-2026',
        },
        {
          id: 'sess-4',
          rotulo: 'Sessão 4',
          title: 'Sessão 4',
          nome: 'Sessão 4',
          data: '12-10-2026',
        },
      ]);
    });
  });

  it('keeps self-assessment with peer grades at session scope without affecting the final grade', async () => {
    const now = new Date('2026-10-12T12:00:00.000Z');
    gradesRepository.findProblem.mockResolvedValue({ id: input.problemId });
    gradesRepository.findProblemData.mockResolvedValue({
      ...emptyData,
      sessions: [
        {
          id: 'session-1',
          date: '2026-10-02',
          self_eval_released: true,
          self_eval_deadline_ms: Date.parse('2026-10-05T12:00:00.000Z'),
          peer_eval_released: true,
          peer_eval_deadline_ms: Date.parse('2026-10-05T12:00:00.000Z'),
        },
        { id: 'session-2', date: '2026-10-09', self_eval_released: true, peer_eval_released: true },
      ],
      students: [{ id: 'student-1', name: 'Ana Souza', matricula: '20260001' }],
      formulas: [{ id: 'formula-problem', scope: 'PROBLEMA', version: 2 }],
      scores: [
        { session_id: 'session-1', student_id: 'student-1', criterion_id: 'c1', score: '8.5' },
      ],
      attendances: [
        { session_id: 'session-1', student_id: 'student-1', status: 'PRESENT' },
        { session_id: 'session-2', student_id: 'student-1', status: 'PRESENT' },
      ],
      criteria: [{ id: 'c1', session_id: 'session-1', weight: 1 }],
      selfScores: [{ session_id: 'session-1', student_id: 'student-1', score: '9.00' }],
      peerScores: [
        { session_id: 'session-1', student_id: 'student-1', score: '8.00' },
        { session_id: 'session-1', student_id: 'student-1', score: '6.00' },
      ],
    });
    gradesRepository.findFormulaComponents.mockResolvedValue([
      { formula_id: 'formula-problem', type: 'MEDIA_SESSOES', weight: '60' },
      { formula_id: 'formula-problem', type: 'AUTOAVALIACAO', weight: '20' },
      { formula_id: 'formula-problem', type: 'PARES', weight: '20' },
    ]);

    const result = await useCase.execute(input, now);

    expect(result.alunos[0]).toMatchObject({
      notaFinal: 8.5,
      autoavaliacao: { nota: 9, situacao: 'AVALIADA' },
      pares: { nota: 7, situacao: 'AVALIADA' },
      sessoes: [
        {
          sessaoId: 'session-1',
          nota: 8.5,
          situacao: 'AVALIADA',
          autoavaliacao: { nota: 9, situacao: 'AVALIADA' },
          pares: { nota: 7, situacao: 'AVALIADA' },
        },
        {
          sessaoId: 'session-2',
          autoavaliacao: { nota: null, situacao: 'PENDENTE' },
          pares: { nota: null, situacao: 'PENDENTE' },
        },
      ],
    });
  });

  it('assigns weight 1 to a session added after final formula customization', async () => {
    gradesRepository.findProblem.mockResolvedValue({ id: input.problemId });
    gradesRepository.findProblemData.mockResolvedValue({
      ...emptyData,
      sessions: ['session-1', 'session-2', 'session-3'].map((id) => ({ id, date: '2026-10-02' })),
      students: [{ id: 'student-1', name: 'Ana Souza', matricula: '20260001' }],
      formulas: [{ id: 'formula-problem', scope: 'PROBLEMA', version: 2 }],
      criteria: ['session-1', 'session-2', 'session-3'].map((session_id) => ({
        id: `criterion-${session_id}`,
        session_id,
        weight: 1,
      })),
      scores: [
        {
          session_id: 'session-1',
          student_id: 'student-1',
          criterion_id: 'criterion-session-1',
          score: 8,
        },
        {
          session_id: 'session-2',
          student_id: 'student-1',
          criterion_id: 'criterion-session-2',
          score: 4,
        },
        {
          session_id: 'session-3',
          student_id: 'student-1',
          criterion_id: 'criterion-session-3',
          score: 10,
        },
      ],
      attendances: ['session-1', 'session-2', 'session-3'].map((session_id) => ({
        session_id,
        student_id: 'student-1',
        status: 'PRESENT',
      })),
    });
    gradesRepository.findFormulaComponents.mockResolvedValue([
      { formula_id: 'formula-problem', type: 'MEDIA_SESSOES', weight: '100' },
      { formula_id: 'formula-problem', type: 'SESSAO', reference_id: 'session-1', weight: '3' },
      { formula_id: 'formula-problem', type: 'SESSAO', reference_id: 'session-2', weight: '1' },
    ]);

    const result = await useCase.execute(input);

    expect(result.alunos[0]?.notaFinal).toBe(7.6);
  });
  describe('planning poker as the peer grade', () => {
    const pokerData = (pokerScores: ProblemGradeData['pokerScores']): ProblemGradeData => ({
      ...emptyData,
      sessions: [{ id: 'session-1', date: '2026-10-02', has_poker: true }],
      students: [
        { id: 'student-1', name: 'Ana Souza', matricula: null },
        { id: 'student-2', name: 'Bruno Lima', matricula: null },
        { id: 'student-3', name: 'Carla Mendes', matricula: null },
      ],
      attendances: ['student-1', 'student-2', 'student-3'].map((id) => ({
        session_id: 'session-1',
        student_id: id,
        status: id === 'student-3' ? 'ABSENT' : 'PRESENT',
      })),
      peerScores: [{ session_id: 'session-1', student_id: 'student-1', score: '2.00' }],
      pokerScores,
    });

    beforeEach(() => gradesRepository.findProblem.mockResolvedValue({ id: 'problem-1' }));

    it('uses the accepted or adjusted planning poker grade instead of the peer form', async () => {
      gradesRepository.findProblemData.mockResolvedValue(
        pokerData([
          { session_id: 'session-1', student_id: 'student-1', score: '8.40' },
          { session_id: 'session-1', student_id: 'student-2', score: '9.50' },
        ]),
      );

      const result = await useCase.execute(input, new Date('2026-10-12T12:00:00.000Z'));

      expect(result.alunos[0]?.sessoes[0]?.pares).toEqual({
        nota: 8.4,
        situacao: 'AVALIADA',
        origem: 'PLANNING_POKER',
      });
      expect(result.alunos[0]?.sessoes[0]).toMatchObject({ nota: 8.4, modalidade: 'PARES' });
      expect(result.alunos[1]?.pares).toMatchObject({ nota: 9.5, situacao: 'AVALIADA' });
    });

    it('leaves a student who was not evaluated without peer data', async () => {
      gradesRepository.findProblemData.mockResolvedValue(pokerData([]));

      const result = await useCase.execute(input, new Date('2026-10-12T12:00:00.000Z'));

      expect(result.alunos[0]?.sessoes[0]?.pares).toEqual({
        nota: null,
        situacao: 'SEM_AVALIACOES',
        origem: 'PLANNING_POKER',
      });
      expect(result.alunos[2]?.sessoes[0]?.pares.situacao).toBe('AUSENTE');
    });
  });

  describe('session grade resolution from active student modalities', () => {
    it('calculates session grade from self-assessment when tutor did not evaluate directly', async () => {
      gradesRepository.findProblem.mockResolvedValue({ id: input.problemId });
      gradesRepository.findProblemData.mockResolvedValue({
        ...emptyData,
        sessions: [{ id: 'session-1', date: '2026-10-02', self_eval_released: true }],
        students: [{ id: 'student-1', name: 'Ana Souza', matricula: '20260001' }],
        scores: [],
        attendances: [{ session_id: 'session-1', student_id: 'student-1', status: 'PRESENT' }],
        criteria: [{ id: 'c1', session_id: 'session-1', weight: 1 }],
        selfScores: [{ session_id: 'session-1', student_id: 'student-1', score: '8.80' }],
      });

      const result = await useCase.execute(input, new Date('2026-10-12T12:00:00.000Z'));

      expect(result.alunos[0]?.sessoes[0]).toMatchObject({
        sessaoId: 'session-1',
        nota: 8.8,
        situacao: 'AVALIADA',
        modalidade: 'AUTOAVALIACAO',
      });
      expect(result.alunos[0]?.notaFinal).toBe(8.8);
    });

    it('calculates session grade from peer evaluation form when tutor did not evaluate directly', async () => {
      gradesRepository.findProblem.mockResolvedValue({ id: input.problemId });
      gradesRepository.findProblemData.mockResolvedValue({
        ...emptyData,
        sessions: [
          {
            id: 'session-1',
            date: '2026-10-02',
            peer_eval_released: true,
            peer_eval_deadline_ms: Date.parse('2026-10-05T12:00:00.000Z'),
          },
        ],
        students: [{ id: 'student-1', name: 'Ana Souza', matricula: '20260001' }],
        scores: [],
        attendances: [{ session_id: 'session-1', student_id: 'student-1', status: 'PRESENT' }],
        criteria: [{ id: 'c1', session_id: 'session-1', weight: 1 }],
        peerScores: [
          { session_id: 'session-1', student_id: 'student-1', score: '8.00' },
          { session_id: 'session-1', student_id: 'student-1', score: '9.00' },
        ],
      });

      const result = await useCase.execute(input, new Date('2026-10-12T12:00:00.000Z'));

      expect(result.alunos[0]?.sessoes[0]).toMatchObject({
        sessaoId: 'session-1',
        nota: 8.5,
        situacao: 'AVALIADA',
        modalidade: 'PARES',
      });
      expect(result.alunos[0]?.notaFinal).toBe(8.5);
    });

    it('uses the tutor adjustment instead of the peer original score at every grade level', async () => {
      gradesRepository.findProblem.mockResolvedValue({ id: input.problemId });
      gradesRepository.findProblemData.mockResolvedValue({
        ...emptyData,
        sessions: [
          {
            id: 'session-1',
            date: '2026-10-02',
            peer_eval_released: true,
            peer_eval_deadline_ms: Date.parse('2026-10-05T12:00:00.000Z'),
          },
        ],
        students: [{ id: 'student-1', name: 'Ana Souza', matricula: '20260001' }],
        scores: [],
        attendances: [{ session_id: 'session-1', student_id: 'student-1', status: 'PRESENT' }],
        criteria: [{ id: 'c1', session_id: 'session-1', weight: 1 }],
        peerScores: [
          { session_id: 'session-1', student_id: 'student-1', score: '6.00' },
          { session_id: 'session-1', student_id: 'student-1', score: '6.00' },
        ],
        peerAdjustments: [{ session_id: 'session-1', student_id: 'student-1', score: '9.50' }],
      });

      const result = await useCase.execute(input, new Date('2026-10-12T12:00:00.000Z'));

      expect(result.alunos[0]?.sessoes[0]).toMatchObject({
        sessaoId: 'session-1',
        nota: 9.5,
        situacao: 'AVALIADA',
      });
      expect(result.alunos[0]?.notaFinal).toBe(9.5);
    });

    it('gives precedence to tutor adjustment over student original grade (notaFinal = notaAjustadaTutor ?? notaOriginalAluno)', async () => {
      gradesRepository.findProblem.mockResolvedValue({ id: input.problemId });
      gradesRepository.findProblemData.mockResolvedValue({
        ...emptyData,
        sessions: [{ id: 'session-1', date: '2026-10-02', self_eval_released: true }],
        students: [
          { id: 'student-1', name: 'Ana Souza', matricula: '20260001' },
          { id: 'student-2', name: 'João Silva', matricula: '20260002' },
        ],
        scores: [],
        attendances: [
          { session_id: 'session-1', student_id: 'student-1', status: 'PRESENT' },
          { session_id: 'session-1', student_id: 'student-2', status: 'PRESENT' },
        ],
        criteria: [{ id: 'c1', session_id: 'session-1', weight: 1 }],
        selfScores: [
          { session_id: 'session-1', student_id: 'student-1', score: '8.50' },
          { session_id: 'session-1', student_id: 'student-2', score: '8.00' },
        ],
        tutorAdjustments: [{ session_id: 'session-1', student_id: 'student-1', score: '10.00' }],
      });

      const result = await useCase.execute(input, new Date('2026-10-12T12:00:00.000Z'));

      expect(result.alunos[0]?.sessoes[0]).toMatchObject({
        sessaoId: 'session-1',
        nota: 10.0,
        situacao: 'AVALIADA',
      });
      expect(result.alunos[0]?.notaFinal).toBe(10.0);

      expect(result.alunos[1]?.sessoes[0]).toMatchObject({
        sessaoId: 'session-1',
        nota: 8.0,
        situacao: 'AVALIADA',
      });
      expect(result.alunos[1]?.notaFinal).toBe(8.0);
    });
  });

  describe('feedback grade overrides', () => {
    it('recalculates the problem average from the feedback session grade override', async () => {
      gradesRepository.findProblem.mockResolvedValue({ id: input.problemId });
      gradesRepository.findProblemData.mockResolvedValue({
        ...emptyData,
        sessions: [
          { id: 'session-1', date: '2026-10-02' },
          { id: 'session-2', date: '2026-10-09' },
        ],
        students: [{ id: 'student-1', name: 'Ana Souza', matricula: '20260001' }],
        scores: [
          { session_id: 'session-1', student_id: 'student-1', criterion_id: 'c1', score: 6.0 },
          { session_id: 'session-2', student_id: 'student-1', criterion_id: 'c2', score: 8.2 },
        ],
        criteria: [
          { id: 'c1', session_id: 'session-1', weight: 1 },
          { id: 'c2', session_id: 'session-2', weight: 1 },
        ],
        attendances: [
          { session_id: 'session-1', student_id: 'student-1', status: 'PRESENT' },
          { session_id: 'session-2', student_id: 'student-1', status: 'PRESENT' },
        ],
        feedbacks: [
          {
            student_id: 'student-1',
            session_id: 'session-1',
            scope: 'ALUNO',
            grade: 10.0,
          },
        ],
      });

      const result = await useCase.execute(input, new Date('2026-10-12T12:00:00.000Z'));

      expect(result.alunos[0]?.sessoes[0]?.nota).toBe(10.0);
      expect(result.alunos[0]?.sessoes[0]?.situacao).toBe('AVALIADA');
      expect(result.alunos[0]?.sessoes[1]?.nota).toBe(8.2);
      expect(result.alunos[0]?.notaFinal).toBe(9.1);
    });
  });
});
