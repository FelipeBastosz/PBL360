import { describe, expect, it, vi, beforeEach } from 'vitest';
import { api } from './api';
import { feedbackService } from './feedback.service';

vi.mock('./api', () => ({
  api: {
    get: vi.fn(),
    put: vi.fn(),
  },
}));

describe('feedbackService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches feedback templates catalog', async () => {
    const mockTemplates = [
      {
        id: 'tmpl-1',
        titulo: 'Boa participação',
        texto: 'Demonstrou participação ativa.',
      },
    ];
    vi.mocked(api.get).mockResolvedValueOnce({ data: mockTemplates });

    const result = await feedbackService.listTemplates();

    expect(api.get).toHaveBeenCalledWith('/modelos-feedback');
    expect(result).toEqual(mockTemplates);
  });

  it('fetches session feedback for the student', async () => {
    const mockData = {
      id: 'fb-1',
      autor: { id: 'tutor-1', nome: 'Prof. Silva' },
      texto: 'Ótima participação na discussão.',
      criadoEm: '2026-03-20T10:00:00Z',
      editadoEm: null,
      novo: true,
      nota: null,
    };
    vi.mocked(api.get).mockResolvedValueOnce({ data: mockData });

    const result = await feedbackService.getMySessionFeedback('sess-1');

    expect(api.get).toHaveBeenCalledWith('/sessoes/sess-1/meu-feedback');
    expect(result).toEqual(mockData);
  });

  it('fetches problem feedbacks for the student', async () => {
    const mockData = {
      notaFinal: 8.5,
      geral: {
        id: 'fb-geral',
        autor: { id: 'tutor-1', nome: 'Prof. Silva' },
        texto: 'Bom progresso geral.',
        criadoEm: '2026-03-21T10:00:00Z',
        editadoEm: null,
        novo: false,
        nota: null,
      },
      sessoes: [],
    };
    vi.mocked(api.get).mockResolvedValueOnce({ data: mockData });

    const result = await feedbackService.getMyProblemFeedbacks('room-1', 'prob-1');

    expect(api.get).toHaveBeenCalledWith('/salas/room-1/problemas/prob-1/meus-feedbacks');
    expect(result).toEqual(mockData);
  });

  it('fetches problem feedbacks for the professor', async () => {
    const mockData = {
      geral: {
        id: 'fb-geral',
        escopo: 'PROBLEMA' as const,
        texto: 'Feedback geral da turma.',
        criadoEm: '2026-03-21T10:00:00Z',
        editadoEm: null,
      },
      alunos: [],
    };
    vi.mocked(api.get).mockResolvedValueOnce({ data: mockData });

    const result = await feedbackService.getProblemFeedbacks('room-1', 'prob-1');

    expect(api.get).toHaveBeenCalledWith('/salas/room-1/problemas/prob-1/feedbacks');
    expect(result).toEqual(mockData);
  });

  it('saves general problem feedback sending only texto payload', async () => {
    const mockSaved = {
      id: 'fb-geral',
      escopo: 'PROBLEMA' as const,
      texto: 'Excelente discussão da turma.',
      criadoEm: '2026-03-21T10:00:00Z',
      editadoEm: null,
    };
    vi.mocked(api.put).mockResolvedValueOnce({ data: mockSaved });

    const result = await feedbackService.saveGeneralFeedback('room-1', 'prob-1', {
      texto: 'Excelente discussão da turma.',
    });

    expect(api.put).toHaveBeenCalledWith('/salas/room-1/problemas/prob-1/feedbacks/geral', {
      texto: 'Excelente discussão da turma.',
    });
    expect(result).toEqual(mockSaved);
  });

  it('returns null when clearing general problem feedback with empty texto', async () => {
    vi.mocked(api.put).mockResolvedValueOnce({ data: null });

    const result = await feedbackService.saveGeneralFeedback('room-1', 'prob-1', { texto: '' });

    expect(api.put).toHaveBeenCalledWith('/salas/room-1/problemas/prob-1/feedbacks/geral', {
      texto: '',
    });
    expect(result).toBeNull();
  });

  it('returns null when clearing student problem feedback returns null', async () => {
    vi.mocked(api.put).mockResolvedValueOnce({ data: null });

    const result = await feedbackService.saveStudentFeedback('room-1', 'prob-1', 'aluno-1', {
      escopo: 'ALUNO',
      destinatario_id: 'aluno-1',
      nota: 8.5,
      texto: '',
    });

    expect(api.put).toHaveBeenCalledWith(
      '/salas/room-1/problemas/prob-1/feedbacks/alunos/aluno-1',
      {
        escopo: 'ALUNO',
        destinatario_id: 'aluno-1',
        nota: 8.5,
        texto: '',
      },
    );
    expect(result).toBeNull();
  });
});
