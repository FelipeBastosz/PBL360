import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/authContext';
import { ToastProvider } from '@/contexts/ToastProvider';
import { ApiError } from '@/services/apiError';
import { sessionService } from '@/services/session.service';
import { studentUser, tutorUser } from '@/testing/renderApp';
import type { UserResponse } from '@/types/auth';
import type { SessionAttachment } from '@/types/session';
import { SessionAttachments } from './SessionAttachments';

vi.mock('@/services/session.service');

const attachment = (
  id: string,
  nomeArquivo: string,
  minutesAgo = 120,
  enviadoPor = { id: 'u1', nome: 'João Pedro' },
): SessionAttachment => ({
  id,
  nomeArquivo,
  tipo: 'application/pdf',
  tamanho: 1024,
  enviadoPor,
  enviadoEm: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
});

function renderAttachments(canUpload = true, user: UserResponse = studentUser) {
  return render(
    <AuthContext.Provider value={{ user, isAuthenticated: true, login: vi.fn(), logout: vi.fn() }}>
      <ToastProvider>
        <SessionAttachments sessionId="s1" canUpload={canUpload} />
      </ToastProvider>
    </AuthContext.Provider>,
  );
}

const mine = () =>
  attachment('a3', 'Meu_Resumo.pdf', 5, { id: studentUser.id, nome: studentUser.nome });

const pick = (file: File) =>
  fireEvent.change(screen.getByLabelText('Documento PDF'), { target: { files: [file] } });

describe('SessionAttachments', () => {
  beforeEach(() => {
    vi.mocked(sessionService.listAttachments).mockResolvedValue([
      attachment('a1', 'Relatório_Parcial_Fase1.pdf'),
    ]);
  });

  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it('lists each attachment with its sender metadata', async () => {
    renderAttachments();

    expect(await screen.findByText('Relatório_Parcial_Fase1.pdf')).toBeInTheDocument();
    expect(screen.getByText('Enviado por João • Há 2 horas')).toBeInTheDocument();
    expect(screen.getByText('1 arquivo')).toBeInTheDocument();
  });

  it('shows an uploaded PDF at the top of the list', async () => {
    vi.mocked(sessionService.uploadAttachment).mockResolvedValue(
      attachment('a2', 'Pesquisa.pdf', 0),
    );
    renderAttachments();
    await screen.findByText('Relatório_Parcial_Fase1.pdf');
    const file = new File(['%PDF-1.7'], 'Pesquisa.pdf', { type: 'application/pdf' });

    pick(file);

    expect(await screen.findByText('Documento anexado.')).toBeInTheDocument();
    expect(sessionService.uploadAttachment).toHaveBeenCalledWith('s1', file);
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Pesquisa.pdf');
    expect(screen.getByText('2 arquivos')).toBeInTheDocument();
  });

  it('refuses a file that is not a PDF without calling the API', async () => {
    renderAttachments();
    await screen.findByText('Relatório_Parcial_Fase1.pdf');

    pick(new File(['docx'], 'trabalho.docx', { type: 'application/vnd.openxmlformats' }));

    expect(await screen.findByText('Envie um arquivo PDF.')).toBeInTheDocument();
    expect(sessionService.uploadAttachment).not.toHaveBeenCalled();
  });

  it('refuses a PDF above 10 MB without calling the API', async () => {
    renderAttachments();
    await screen.findByText('Relatório_Parcial_Fase1.pdf');
    const big = new File(['%PDF'], 'grande.pdf', { type: 'application/pdf' });
    Object.defineProperty(big, 'size', { value: 10 * 1024 * 1024 + 1 });

    pick(big);

    expect(await screen.findByText('O arquivo deve ter no máximo 10 MB.')).toBeInTheDocument();
    expect(sessionService.uploadAttachment).not.toHaveBeenCalled();
  });

  it('downloads an attachment with its file name', async () => {
    vi.mocked(sessionService.downloadAttachment).mockResolvedValue(new Blob(['%PDF']));
    URL.createObjectURL = vi.fn(() => 'blob:anexo');
    URL.revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    renderAttachments(false);

    fireEvent.click(
      await screen.findByRole('button', { name: 'Baixar Relatório_Parcial_Fase1.pdf' }),
    );

    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(sessionService.downloadAttachment).toHaveBeenCalledWith('s1', 'a1');
    expect(screen.queryByRole('button', { name: /Adicionar Documento/ })).not.toBeInTheDocument();
    click.mockRestore();
  });

  describe('deleting', () => {
    describe('as the student who sent a document', () => {
      beforeEach(() => {
        vi.mocked(sessionService.listAttachments).mockResolvedValue([
          mine(),
          attachment('a1', 'Relatório_Parcial_Fase1.pdf'),
        ]);
        vi.mocked(sessionService.deleteAttachment).mockResolvedValue(undefined);
      });

      it('offers deletion only for the documents the student sent', async () => {
        renderAttachments();

        expect(
          await screen.findByRole('button', { name: 'Excluir Meu_Resumo.pdf' }),
        ).toBeInTheDocument();
        expect(
          screen.queryByRole('button', { name: 'Excluir Relatório_Parcial_Fase1.pdf' }),
        ).not.toBeInTheDocument();
      });

      it('asks for confirmation before deleting', async () => {
        renderAttachments();

        fireEvent.click(await screen.findByRole('button', { name: 'Excluir Meu_Resumo.pdf' }));

        expect(screen.getByText('Excluir este documento?')).toBeInTheDocument();
        expect(sessionService.deleteAttachment).not.toHaveBeenCalled();
      });

      it('deletes the own document once confirmed', async () => {
        renderAttachments();

        fireEvent.click(await screen.findByRole('button', { name: 'Excluir Meu_Resumo.pdf' }));
        fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));

        expect(await screen.findByText('Documento excluído.')).toBeInTheDocument();
        expect(sessionService.deleteAttachment).toHaveBeenCalledWith('s1', 'a3');
        expect(screen.queryByText('Meu_Resumo.pdf')).not.toBeInTheDocument();
        expect(screen.getByText('1 arquivo')).toBeInTheDocument();
      });
    });

    it('keeps the document when the deletion is cancelled', async () => {
      vi.mocked(sessionService.listAttachments).mockResolvedValue([mine()]);
      renderAttachments();

      fireEvent.click(await screen.findByRole('button', { name: 'Excluir Meu_Resumo.pdf' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

      expect(screen.getByText('Meu_Resumo.pdf')).toBeInTheDocument();
      expect(screen.queryByText('Excluir este documento?')).not.toBeInTheDocument();
      expect(sessionService.deleteAttachment).not.toHaveBeenCalled();
    });

    it('lets a tutor delete a document sent by a student', async () => {
      vi.mocked(sessionService.deleteAttachment).mockResolvedValue(undefined);
      renderAttachments(true, tutorUser);

      fireEvent.click(
        await screen.findByRole('button', { name: 'Excluir Relatório_Parcial_Fase1.pdf' }),
      );
      fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));

      await waitFor(() =>
        expect(screen.queryByText('Relatório_Parcial_Fase1.pdf')).not.toBeInTheDocument(),
      );
      expect(sessionService.deleteAttachment).toHaveBeenCalledWith('s1', 'a1');
    });

    it('keeps the document with the API reason when the deletion is refused', async () => {
      vi.mocked(sessionService.listAttachments).mockResolvedValue([mine()]);
      vi.mocked(sessionService.deleteAttachment).mockRejectedValue(
        new ApiError(403, ['Você só pode excluir os anexos que você enviou.']),
      );
      renderAttachments();

      fireEvent.click(await screen.findByRole('button', { name: 'Excluir Meu_Resumo.pdf' }));
      fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));

      expect(
        await screen.findByText('Você só pode excluir os anexos que você enviou.'),
      ).toBeInTheDocument();
      expect(screen.getByText('Meu_Resumo.pdf')).toBeInTheDocument();
    });
  });
});
