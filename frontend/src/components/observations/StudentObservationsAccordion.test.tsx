import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiError';
import { observationService } from '@/services/observation.service';
import { StudentObservationsAccordion } from './StudentObservationsAccordion';

vi.mock('@/services/observation.service', () => ({
  observationService: {
    listTags: vi.fn(),
    listStudentObservations: vi.fn(),
  },
}));

describe('StudentObservationsAccordion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not fetch observations when studentId is null or sessionId is missing', () => {
    const { container } = render(<StudentObservationsAccordion sessionId="s1" studentId={null} />);

    expect(container).toBeEmptyDOMElement();
    expect(observationService.listStudentObservations).not.toHaveBeenCalled();
    expect(observationService.listTags).not.toHaveBeenCalled();
  });

  describe('with observations', () => {
    function mockTwoObservations() {
      vi.mocked(observationService.listStudentObservations).mockResolvedValue({
        observacoes: [
          {
            id: 'obs-1',
            marcacoes: [{ id: 't1', nome: 'Atraso' }],
            texto: null,
            criadaEm: '2026-11-29T10:00:00.000Z',
          },
          {
            id: 'obs-2',
            marcacoes: [{ id: 't-old', nome: 'Tag Desativada' }],
            texto: null,
            criadaEm: '2026-11-29T09:00:00.000Z',
          },
        ],
        contagem: { t1: 1, 't-old': 3 },
      });
    }

    it('loads the student observations without the tag catalog', async () => {
      mockTwoObservations();
      render(<StudentObservationsAccordion sessionId="s1" studentId="st1" />);

      expect(vi.mocked(observationService.listStudentObservations).mock.calls).toEqual([
        ['s1', 'st1'],
      ]);
      expect(vi.mocked(observationService.listTags).mock.calls).toEqual([]);
      expect(
        await screen.findByRole('button', { name: /Observações da sessão/i }),
      ).toBeInTheDocument();
    });

    it('shows a collapsed header with the total marking count', async () => {
      mockTwoObservations();
      render(<StudentObservationsAccordion sessionId="s1" studentId="st1" />);

      const toggle = await screen.findByRole('button', { name: /Observações da sessão/i });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(within(toggle).getByLabelText('4 marcações')).toHaveTextContent('4');
    });

    it('expands the list of markings with their counts', async () => {
      mockTwoObservations();
      const user = userEvent.setup();
      render(<StudentObservationsAccordion sessionId="s1" studentId="st1" />);

      const toggle = await screen.findByRole('button', { name: /Observações da sessão/i });
      await user.click(toggle);

      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByText('Atraso')).toBeInTheDocument();
      expect(screen.getByText('Tag Desativada')).toBeInTheDocument();
      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('3')).toBeInTheDocument();
    });

    it('renders the expanded list without editing controls', async () => {
      mockTwoObservations();
      const user = userEvent.setup();
      render(<StudentObservationsAccordion sessionId="s1" studentId="st1" />);

      await user.click(await screen.findByRole('button', { name: /Observações da sessão/i }));

      expect(
        screen.queryByRole('button', { name: /\+|−|Marcar|Criar|Remover/i }),
      ).not.toBeInTheDocument();
    });
  });

  it('shows the empty state with a zero counter when the student has no observations', async () => {
    vi.mocked(observationService.listStudentObservations).mockResolvedValue({
      observacoes: [],
      contagem: {},
    });

    const user = userEvent.setup();
    render(<StudentObservationsAccordion sessionId="s1" studentId="st1" />);

    const toggle = await screen.findByRole('button', { name: /Observações da sessão/i });
    expect(within(toggle).getByLabelText('0 marcações')).toHaveTextContent('0');

    await user.click(toggle);
    expect(screen.getByText('Nenhuma marcação registrada nesta sessão.')).toBeInTheDocument();
  });

  it('reloads observations from the retry button after a load error', async () => {
    vi.mocked(observationService.listStudentObservations)
      .mockRejectedValueOnce(new ApiError(500, ['Erro ao carregar observações.']))
      .mockResolvedValueOnce({
        observacoes: [
          {
            id: 'obs-1',
            marcacoes: [{ id: 't1', nome: 'Atraso' }],
            texto: null,
            criadaEm: '2026-11-29T10:00:00.000Z',
          },
        ],
        contagem: { t1: 1 },
      });

    const user = userEvent.setup();
    render(<StudentObservationsAccordion sessionId="s1" studentId="st1" />);

    expect(await screen.findByText('Erro ao carregar observações.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    const toggle = await screen.findByRole('button', { name: /Observações da sessão/i });
    expect(within(toggle).getByLabelText('1 marcações')).toHaveTextContent('1');
    expect(observationService.listStudentObservations).toHaveBeenCalledTimes(2);
  });
});
