import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiError';
import { observationService } from '@/services/observation.service';
import { StudentObservationTagsPage } from './StudentObservationTagsPage';

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { nome: 'Professor Silva', tipo: 'PROFESSOR' } }),
}));

vi.mock('@/services/observation.service');

const mockTags = [
  { id: 't1', nome: 'Celular fora de contexto' },
  { id: 't2', nome: 'Atraso' },
];

describe('StudentObservationTagsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(observationService.listTags).mockResolvedValue(mockTags);
    vi.mocked(observationService.listStudentObservations).mockResolvedValue({
      observacoes: [],
      contagem: {},
    });
  });

  function renderPage(sessionId = 's1', studentId = 'st1') {
    return render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: `/sessoes/${sessionId}/avaliacao/${studentId}/marcacoes`,
            state: { studentName: 'Ana Souza' },
          },
        ]}
      >
        <Routes>
          <Route
            path="/sessoes/:sessionId/avaliacao/:studentId/marcacoes"
            element={<StudentObservationTagsPage />}
          />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('renders list of all available tags with marking buttons', async () => {
    renderPage();

    expect(await screen.findByText('Celular fora de contexto')).toBeInTheDocument();
    expect(screen.getByText('Atraso')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /criar nova marcação/i })).toBeInTheDocument();
  });

  it('creates and marks a new custom tag', async () => {
    const createdTag = { id: 't3', nome: 'Iniciativa' };
    vi.mocked(observationService.createTag).mockResolvedValue(createdTag);
    vi.mocked(observationService.registerObservation).mockResolvedValue({
      id: 'obs-new',
      marcacoes: [createdTag],
      texto: null,
      criadaEm: '2026-11-29T10:00:00.000Z',
    });

    renderPage();

    await screen.findByRole('button', { name: /criar nova marcação/i });
    await userEvent.click(screen.getByRole('button', { name: /criar nova marcação/i }));

    const input = screen.getByPlaceholderText('Nome da nova marcação');
    await userEvent.type(input, 'Iniciativa');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => {
      expect(observationService.createTag).toHaveBeenCalledWith('Iniciativa');
      expect(observationService.registerObservation).toHaveBeenCalledWith('s1', 'st1', {
        marcacaoIds: ['t3'],
      });
    });
  });

  it('keeps form open and shows error message on 409 duplicate active tag', async () => {
    vi.mocked(observationService.createTag).mockRejectedValue(
      new ApiError(409, ['Você já tem uma marcação com esse nome.']),
    );

    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: /criar nova marcação/i }));
    const input = screen.getByPlaceholderText('Nome da nova marcação');
    await userEvent.type(input, 'Atraso');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Você já tem uma marcação com esse nome.')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Nome da nova marcação')).toHaveValue('Atraso');
  });

  it('rolls back optimistic decrement and displays 403 co-tutor error', async () => {
    vi.mocked(observationService.listStudentObservations).mockResolvedValue({
      observacoes: [
        {
          id: 'obs-other',
          marcacoes: [{ id: 't2', nome: 'Atraso' }],
          texto: null,
          criadaEm: '2026-11-29T10:00:00.000Z',
        },
      ],
      contagem: { t2: 1 },
    });
    vi.mocked(observationService.undoObservation).mockRejectedValue(
      new ApiError(403, ['Só quem registrou a observação pode desfazê-la.']),
    );

    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Diminuir Atraso' }));
    expect(
      await screen.findByText('Só quem registrou a observação pode desfazê-la.'),
    ).toBeInTheDocument();
    expect(screen.getByText('1 marcações')).toBeInTheDocument();
  });
});
