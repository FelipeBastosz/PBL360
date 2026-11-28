import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/authContext';
import { ToastProvider } from '@/contexts/ToastProvider';
import { ApiError } from '@/services/apiError';
import { sessionService } from '@/services/session.service';
import { studentUser, tutorUser } from '@/testing/renderApp';
import type { UserResponse } from '@/types/auth';
import type { SessionAttachment, SessionAttachmentCategory } from '@/types/session';
import { SessionAttachments } from './SessionAttachments';

vi.mock('@/services/session.service');

const attachment = (
  id: string,
  nomeArquivo: string,
  minutesAgo = 120,
  enviadoPor = { id: 'u1', nome: 'João Pedro' },
  categoria: SessionAttachmentCategory = 'ANEXO_SESSAO',
): SessionAttachment => ({
  id,
  nomeArquivo,
  tipo: 'application/pdf',
  tamanho: 1024,
  categoria,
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

const mine = (categoria: SessionAttachmentCategory = 'ANEXO_SESSAO') =>
  attachment('a3', 'Meu_Resumo.pdf', 5, { id: studentUser.id, nome: studentUser.nome }, categoria);

const pick = (file: File, label = 'Documento PDF') =>
  fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } });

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

  it('lists the attachments with who sent them and when', async () => {
    renderAttachments();

    expect(await screen.findByText('Relatório_Parcial_Fase1.pdf')).toBeInTheDocument();
    expect(screen.getByText('Enviado por João • Há 2 horas')).toBeInTheDocument();
    expect(screen.getByText('1 arquivo')).toBeInTheDocument();
  });

  it('uploads a PDF and shows it at the top of the list', async () => {
    vi.mocked(sessionService.uploadAttachment).mockResolvedValue(
      attachment('a2', 'Pesquisa.pdf', 0),
    );
    renderAttachments();
    await screen.findByText('Relatório_Parcial_Fase1.pdf');
    const file = new File(['%PDF-1.7'], 'Pesquisa.pdf', { type: 'application/pdf' });

    pick(file);

    expect(await screen.findByText('Documento anexado.')).toBeInTheDocument();
    expect(sessionService.uploadAttachment).toHaveBeenCalledWith('s1', file, 'ANEXO_SESSAO');
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Pesquisa.pdf');
    expect(screen.getByText('2 arquivos')).toBeInTheDocument();
  });

  describe('Relatório de Mesa section', () => {
    it('renders Relatório de Mesa right above Anexos da Sessão and partitions items by category', async () => {
      vi.mocked(sessionService.listAttachments).mockResolvedValue([
        attachment('r1', 'Ata_Mesa_1.pdf', 30, { id: 'u2', nome: 'Maria Silva' }, 'RELATORIO_MESA'),
        attachment('a1', 'Relatório_Parcial_Fase1.pdf'),
      ]);
      renderAttachments();

      const reportHeading = await screen.findByRole('heading', { name: 'Relatório de Mesa' });
      const attachmentsHeading = screen.getByRole('heading', { name: 'Anexos da Sessão' });
      expect(
        Boolean(
          reportHeading.compareDocumentPosition(attachmentsHeading) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        ),
      ).toBe(true);
      expect(screen.getByText('Ata_Mesa_1.pdf')).toBeInTheDocument();
      expect(screen.getByText('1 relatório')).toBeInTheDocument();
      expect(screen.getByText('1 arquivo')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Adicionar Relatório/ })).toBeInTheDocument();
    });

    it('uploads a table report with category RELATORIO_MESA', async () => {
      vi.mocked(sessionService.uploadAttachment).mockResolvedValue(
        attachment('r2', 'Relatorio_Mesa.pdf', 0, undefined, 'RELATORIO_MESA'),
      );
      renderAttachments();
      await screen.findByText('Nenhum relatório anexado ainda.');
      const file = new File(['%PDF-1.7'], 'Relatorio_Mesa.pdf', { type: 'application/pdf' });

      pick(file, 'Relatório de Mesa PDF');

      expect(await screen.findByText('Relatório anexado.')).toBeInTheDocument();
      expect(sessionService.uploadAttachment).toHaveBeenCalledWith('s1', file, 'RELATORIO_MESA');
      expect(screen.getByText('Relatorio_Mesa.pdf')).toBeInTheDocument();
      expect(screen.getByText('1 relatório')).toBeInTheDocument();
    });

    it('deletes a table report with report-specific confirmation and toast', async () => {
      vi.mocked(sessionService.listAttachments).mockResolvedValue([mine('RELATORIO_MESA')]);
      vi.mocked(sessionService.deleteAttachment).mockResolvedValue(undefined);
      renderAttachments();

      fireEvent.click(await screen.findByRole('button', { name: 'Excluir Meu_Resumo.pdf' }));
      expect(screen.getByText('Excluir este relatório?')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));

      expect(await screen.findByText('Relatório excluído.')).toBeInTheDocument();
      expect(sessionService.deleteAttachment).toHaveBeenCalledWith('s1', 'a3');
      expect(screen.getByText('Nenhum relatório anexado ainda.')).toBeInTheDocument();
    });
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
    it('lets a student delete only the documents they sent, after confirming', async () => {
      vi.mocked(sessionService.listAttachments).mockResolvedValue([
        mine(),
        attachment('a1', 'Relatório_Parcial_Fase1.pdf'),
      ]);
      vi.mocked(sessionService.deleteAttachment).mockResolvedValue(undefined);
      renderAttachments();

      fireEvent.click(await screen.findByRole('button', { name: 'Excluir Meu_Resumo.pdf' }));
      expect(
        screen.queryByRole('button', { name: 'Excluir Relatório_Parcial_Fase1.pdf' }),
      ).not.toBeInTheDocument();
      expect(sessionService.deleteAttachment).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));

      expect(await screen.findByText('Documento excluído.')).toBeInTheDocument();
      expect(sessionService.deleteAttachment).toHaveBeenCalledWith('s1', 'a3');
      expect(screen.queryByText('Meu_Resumo.pdf')).not.toBeInTheDocument();
      expect(screen.getByText('1 arquivo')).toBeInTheDocument();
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

    it('keeps the document and explains when the API refuses', async () => {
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
