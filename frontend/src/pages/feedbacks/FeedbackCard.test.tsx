import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearUserPhotoCache } from '@/hooks/useUserPhoto';
import { ApiError } from '@/services/apiError';
import { userService } from '@/services/user.service';
import { FeedbackCard } from './FeedbackCard';

vi.mock('@/services/user.service', () => ({
  userService: { getPhoto: vi.fn() },
}));

describe('FeedbackCard', () => {
  const baseAuthor = { id: 'prof-1', nome: 'Prof. Ana Martins' };

  beforeEach(() => {
    clearUserPhotoCache();
    vi.mocked(userService.getPhoto).mockRejectedValue(new ApiError(404, ['Foto não encontrada.']));
  });

  it('shows the photo of the author', async () => {
    vi.mocked(userService.getPhoto).mockResolvedValue(new Blob(['photo'], { type: 'image/png' }));
    render(<FeedbackCard autor={baseAuthor} texto="Muito bem." criadoEm="2026-04-10T14:30:00Z" />);

    expect(
      await screen.findByRole('img', { name: 'Foto de Prof. Ana Martins' }),
    ).toBeInTheDocument();
    expect(userService.getPhoto).toHaveBeenCalledWith('prof-1');
  });

  it('renders author, date, and feedback text', () => {
    render(
      <FeedbackCard
        autor={baseAuthor}
        texto="Excelente argumentação e participação na síntese."
        criadoEm="2026-04-10T14:30:00Z"
      />,
    );

    expect(screen.getByText('Prof. Ana Martins')).toBeInTheDocument();
    expect(
      screen.getByText('Excelente argumentação e participação na síntese.'),
    ).toBeInTheDocument();
  });

  it('renders "Novo" badge when novo is true', () => {
    render(
      <FeedbackCard
        autor={baseAuthor}
        texto="Feedback novo"
        criadoEm="2026-04-10T14:30:00Z"
        novo={true}
      />,
    );

    expect(screen.getByTestId('badge-novo')).toBeInTheDocument();
    expect(screen.getByText('Novo')).toBeInTheDocument();
  });

  it('does not render "Novo" badge when novo is false or undefined', () => {
    render(
      <FeedbackCard
        autor={baseAuthor}
        texto="Feedback lido"
        criadoEm="2026-04-10T14:30:00Z"
        novo={false}
      />,
    );

    expect(screen.queryByTestId('badge-novo')).not.toBeInTheDocument();
  });

  it('renders "editado em" when editadoEm is provided', () => {
    render(
      <FeedbackCard
        autor={baseAuthor}
        texto="Feedback editado"
        criadoEm="2026-04-10T14:30:00Z"
        editadoEm="2026-04-11T09:00:00Z"
      />,
    );

    expect(screen.getByText(/editado em/i)).toBeInTheDocument();
  });

  it('renders score rounded to one decimal place', () => {
    render(
      <FeedbackCard
        autor={baseAuthor}
        texto="Feedback individual com nota"
        criadoEm="2026-04-10T14:30:00Z"
        nota={9.54}
      />,
    );

    expect(screen.getByTestId('feedback-nota')).toHaveTextContent('Nota 9,5');
  });

  it('renders the score with a single decimal place and a comma', () => {
    render(
      <FeedbackCard
        autor={baseAuthor}
        texto="Feedback individual com nota"
        criadoEm="2026-04-10T14:30:00Z"
        nota={8.75}
      />,
    );

    expect(screen.getByTestId('feedback-nota')).toHaveTextContent(/^Nota 8,8$/);
  });

  it('hides an unreleased score without hiding the feedback', () => {
    render(
      <FeedbackCard
        autor={baseAuthor}
        texto="Feedback individual aguardando liberação da nota."
        criadoEm="2026-04-10T14:30:00Z"
        nota={null}
      />,
    );

    expect(screen.queryByTestId('feedback-nota')).not.toBeInTheDocument();
    expect(
      screen.getByText('Feedback individual aguardando liberação da nota.'),
    ).toBeInTheDocument();
  });

  it('renders score badge and discreet empty-text notice when texto is null', () => {
    render(
      <FeedbackCard
        autor={baseAuthor}
        texto={null}
        criadoEm="2026-04-10T14:30:00Z"
        nota={8.5}
        subtitle="Sessão 1 · 10 abr"
        emptyTextMessage="Nenhum feedback textual registrado para esta sessão."
      />,
    );

    expect(screen.getByText('Prof. Ana Martins')).toBeInTheDocument();
    expect(screen.getByText('Sessão 1 · 10 abr')).toBeInTheDocument();
    expect(screen.getByTestId('feedback-nota')).toHaveTextContent('Nota 8,5');
    expect(
      screen.getByText('Nenhum feedback textual registrado para esta sessão.'),
    ).toBeInTheDocument();
  });
});
