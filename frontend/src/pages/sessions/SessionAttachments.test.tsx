import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/authContext';
import { ToastProvider } from '@/contexts/ToastProvider';
import { ApiError } from '@/services/apiError';
import { evaluationService } from '@/services/evaluation.service';
import { sessionService } from '@/services/session.service';
import { studentUser, tutorUser } from '@/testing/renderApp';
import type { UserResponse } from '@/types/auth';
import type { SessionAttachment, SessionAttachmentCategory } from '@/types/session';
import { SessionAttachments } from './SessionAttachments';

vi.mock('@/services/session.service');
vi.mock('@/services/evaluation.service', () => ({
  evaluationService: {
    getSelfAssessment: vi.fn(),
  },
}));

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

const asTableSecretary = () =>
  vi.mocked(evaluationService.getSelfAssessment).mockResolvedValue({
    papel: 'TABLE_SECRETARY',
  } as never);

describe('SessionAttachments', () => {
  beforeEach(() => {
    vi.mocked(evaluationService.getSelfAssessment).mockResolvedValue({ papel: null } as never);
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
    expect(sessionService.uploadAttachment).toHaveBeenCalledWith('s1', file, 'ANEXO_SESSAO');
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Pesquisa.pdf');
    expect(screen.getByText('2 arquivos')).toBeInTheDocument();
  });

  it('does not classify by filename when uploading a file named like a table report in Anexos da Sessão', async () => {
    const file = new File(['%PDF-1.7'], 'Relatorio_Mesa_Final.pdf', { type: 'application/pdf' });
    vi.mocked(sessionService.listAttachments).mockResolvedValue([]);
    vi.mocked(sessionService.uploadAttachment).mockResolvedValue(
      attachment('a4', 'Relatorio_Mesa_Final.pdf', 0, undefined, 'ANEXO_SESSAO'),
    );
    renderAttachments();
    await screen.findByText('Nenhum documento anexado ainda.');

    pick(file, 'Documento PDF');

    expect(await screen.findByText('Documento anexado.')).toBeInTheDocument();
    expect(sessionService.uploadAttachment).toHaveBeenCalledWith('s1', file, 'ANEXO_SESSAO');
    const reportRegion = screen.getByRole('region', { name: 'Relatório de Mesa' });
    const docsRegion = screen.getByRole('region', { name: 'Anexos da Sessão' });
    expect(within(reportRegion).getByText('Nenhum relatório anexado ainda.')).toBeInTheDocument();
    expect(within(reportRegion).getByText('0 relatórios')).toBeInTheDocument();
    expect(within(docsRegion).getByText('Relatorio_Mesa_Final.pdf')).toBeInTheDocument();
  });

  it('ignores file picker cancellation without calling the API', async () => {
    asTableSecretary();
    renderAttachments();
    await screen.findByRole('button', { name: /Adicionar Relatório/ });

    fireEvent.change(screen.getByLabelText('Documento PDF'), { target: { files: [] } });
    fireEvent.change(screen.getByLabelText('Relatório de Mesa PDF'), { target: { files: [] } });

    expect(sessionService.uploadAttachment).not.toHaveBeenCalled();
  });

  it('shows independent empty states when listAttachments fails', async () => {
    vi.mocked(sessionService.listAttachments).mockRejectedValue(new ApiError(500, ['Erro']));
    renderAttachments();

    expect(await screen.findByText('Nenhum relatório anexado ainda.')).toBeInTheDocument();
    expect(screen.getByText('Nenhum documento anexado ainda.')).toBeInTheDocument();
  });

  describe('Relatório de Mesa section', () => {
    it('keeps Adicionar Relatório hidden while attachments are still loading', async () => {
      asTableSecretary();
      let resolveList!: (items: SessionAttachment[]) => void;
      vi.mocked(sessionService.listAttachments).mockImplementation(
        () =>
          new Promise<SessionAttachment[]>((resolve) => {
            resolveList = resolve;
          }),
      );
      renderAttachments();

      await waitFor(() => expect(evaluationService.getSelfAssessment).toHaveBeenCalled());
      expect(screen.queryByRole('button', { name: /Adicionar Relatório/ })).not.toBeInTheDocument();

      resolveList([attachment('r1', 'Ata_Existente.pdf', 10, undefined, 'RELATORIO_MESA')]);
      expect(await screen.findByText('Ata_Existente.pdf')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Adicionar Relatório/ })).not.toBeInTheDocument();
    });

    it('renders Relatório de Mesa right above Anexos da Sessão and partitions items by category', async () => {
      asTableSecretary();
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
      expect(screen.queryByRole('button', { name: /Adicionar Relatório/ })).not.toBeInTheDocument();
    });

    it('hides upload and delete controls on table report for non-secretary students and tutors', async () => {
      vi.mocked(sessionService.listAttachments).mockResolvedValue([
        attachment('r1', 'Ata_Mesa_1.pdf', 30, { id: 'u2', nome: 'Maria Silva' }, 'RELATORIO_MESA'),
      ]);

      const { unmount } = renderAttachments(true, studentUser);
      expect(await screen.findByText('Ata_Mesa_1.pdf')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Baixar Ata_Mesa_1.pdf' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Adicionar Relatório/ })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Excluir Ata_Mesa_1.pdf' }),
      ).not.toBeInTheDocument();
      unmount();

      vi.mocked(evaluationService.getSelfAssessment).mockClear();
      renderAttachments(true, tutorUser);
      expect(await screen.findByText('Ata_Mesa_1.pdf')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Baixar Ata_Mesa_1.pdf' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Adicionar Relatório/ })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Excluir Ata_Mesa_1.pdf' }),
      ).not.toBeInTheDocument();
      expect(evaluationService.getSelfAssessment).not.toHaveBeenCalled();
    });

    it('lets table secretary upload, hides upload button while report exists, and restores it after deletion', async () => {
      asTableSecretary();
      vi.mocked(sessionService.listAttachments).mockResolvedValue([]);
      vi.mocked(sessionService.uploadAttachment).mockResolvedValue(
        attachment('r2', 'Relatorio_Mesa.pdf', 0, undefined, 'RELATORIO_MESA'),
      );
      vi.mocked(sessionService.deleteAttachment).mockResolvedValue(undefined);
      renderAttachments();

      await screen.findByRole('button', { name: /Adicionar Relatório/ });
      const file = new File(['%PDF-1.7'], 'Relatorio_Mesa.pdf', { type: 'application/pdf' });

      pick(file, 'Relatório de Mesa PDF');

      expect(await screen.findByText('Relatório anexado.')).toBeInTheDocument();
      expect(sessionService.uploadAttachment).toHaveBeenCalledWith('s1', file, 'RELATORIO_MESA');
      expect(screen.getByText('Relatorio_Mesa.pdf')).toBeInTheDocument();
      expect(screen.getByText('1 relatório')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Adicionar Relatório/ })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Excluir Relatorio_Mesa.pdf' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
      expect(screen.getByText('Relatorio_Mesa.pdf')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Adicionar Relatório/ })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Excluir Relatorio_Mesa.pdf' }));
      expect(screen.getByText('Excluir este relatório?')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));

      expect(await screen.findByText('Relatório excluído.')).toBeInTheDocument();
      expect(sessionService.deleteAttachment).toHaveBeenCalledWith('s1', 'r2');
      expect(screen.getByText('Nenhum relatório anexado ainda.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Adicionar Relatório/ })).toBeInTheDocument();
    });

    it('shows API error toast when uploading a table report fails', async () => {
      asTableSecretary();
      vi.mocked(sessionService.listAttachments).mockResolvedValue([]);
      vi.mocked(sessionService.uploadAttachment).mockRejectedValue(
        new ApiError(409, ['Esta sessão já possui um relatório de mesa.']),
      );
      renderAttachments();
      await screen.findByRole('button', { name: /Adicionar Relatório/ });
      const file = new File(['%PDF-1.7'], 'Relatorio_Mesa.pdf', { type: 'application/pdf' });

      pick(file, 'Relatório de Mesa PDF');

      expect(
        await screen.findByText('Esta sessão já possui um relatório de mesa.'),
      ).toBeInTheDocument();
      expect(screen.getByText('Nenhum relatório anexado ainda.')).toBeInTheDocument();
    });
  });

  it('refuses a file that is not a PDF without calling the API', async () => {
    asTableSecretary();
    renderAttachments();
    await screen.findByRole('button', { name: /Adicionar Relatório/ });

    pick(new File(['docx'], 'trabalho.docx', { type: 'application/vnd.openxmlformats' }));
    expect(await screen.findByText('Envie um arquivo PDF.')).toBeInTheDocument();

    pick(
      new File(['docx'], 'ata.docx', { type: 'application/vnd.openxmlformats' }),
      'Relatório de Mesa PDF',
    );
    await waitFor(() => expect(screen.getAllByText('Envie um arquivo PDF.')).toHaveLength(2));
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

  it('downloads an attachment with its file name and marks button busy while downloading', async () => {
    let resolveDownload!: (blob: Blob) => void;
    vi.mocked(sessionService.downloadAttachment).mockImplementation(
      () =>
        new Promise<Blob>((resolve) => {
          resolveDownload = resolve;
        }),
    );
    URL.createObjectURL = vi.fn(() => 'blob:anexo');
    URL.revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    renderAttachments(false);

    const downloadButton = await screen.findByRole('button', {
      name: 'Baixar Relatório_Parcial_Fase1.pdf',
    });
    fireEvent.click(downloadButton);

    await waitFor(() => expect(downloadButton).toBeDisabled());
    expect(downloadButton).toHaveAttribute('aria-busy', 'true');

    resolveDownload(new Blob(['%PDF']));

    await waitFor(() => expect(click).toHaveBeenCalled());
    await waitFor(() => expect(downloadButton).toBeEnabled());
    expect(sessionService.downloadAttachment).toHaveBeenCalledWith('s1', 'a1');
    expect(screen.queryByRole('button', { name: /Adicionar Documento/ })).not.toBeInTheDocument();
    click.mockRestore();
  });

  it('shows category-specific error toast when download fails', async () => {
    vi.mocked(sessionService.listAttachments).mockResolvedValue([
      attachment('r1', 'Ata_Mesa.pdf', 30, undefined, 'RELATORIO_MESA'),
      attachment('a1', 'Doc_Sessao.pdf', 20, undefined, 'ANEXO_SESSAO'),
    ]);
    vi.mocked(sessionService.downloadAttachment).mockRejectedValue(new ApiError(500, ['Erro']));
    renderAttachments();

    fireEvent.click(await screen.findByRole('button', { name: 'Baixar Ata_Mesa.pdf' }));
    expect(await screen.findByText('Não foi possível baixar o relatório.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Baixar Doc_Sessao.pdf' }));
    expect(await screen.findByText('Não foi possível baixar o documento.')).toBeInTheDocument();
  });

  it('tracks upload loading state independently when both categories upload concurrently', async () => {
    asTableSecretary();
    vi.mocked(sessionService.listAttachments).mockResolvedValue([]);
    let resolveReport!: (saved: SessionAttachment) => void;
    let resolveDoc!: (saved: SessionAttachment) => void;
    vi.mocked(sessionService.uploadAttachment).mockImplementation((_, __, category) => {
      if (category === 'RELATORIO_MESA') {
        return new Promise((resolve) => {
          resolveReport = resolve;
        });
      }
      return new Promise((resolve) => {
        resolveDoc = resolve;
      });
    });

    renderAttachments();
    const reportBtn = await screen.findByRole('button', { name: /Adicionar Relatório/ });
    const docBtn = screen.getByRole('button', { name: /Adicionar Documento/ });

    const reportFile = new File(['%PDF'], 'Ata.pdf', { type: 'application/pdf' });
    const docFile = new File(['%PDF'], 'Doc.pdf', { type: 'application/pdf' });
    pick(reportFile, 'Relatório de Mesa PDF');
    pick(docFile, 'Documento PDF');

    await waitFor(() => {
      expect(reportBtn).toBeDisabled();
      expect(docBtn).toBeDisabled();
    });
    expect(reportBtn).toHaveAttribute('aria-busy', 'true');
    expect(docBtn).toHaveAttribute('aria-busy', 'true');

    resolveDoc(attachment('a2', 'Doc.pdf', 0));
    expect(await screen.findByText('Documento anexado.')).toBeInTheDocument();
    await waitFor(() => expect(docBtn).toBeEnabled());
    expect(reportBtn).toBeDisabled();
    expect(reportBtn).toHaveAttribute('aria-busy', 'true');

    resolveReport(attachment('r1', 'Ata.pdf', 0, undefined, 'RELATORIO_MESA'));
    expect(await screen.findByText('Relatório anexado.')).toBeInTheDocument();
    expect(screen.getByText('Ata.pdf')).toBeInTheDocument();
  });

  it('tracks download loading state independently for concurrent downloads', async () => {
    const resolvers: Record<string, (blob: Blob) => void> = {};
    vi.mocked(sessionService.listAttachments).mockResolvedValue([
      attachment('d1', 'Doc_1.pdf'),
      attachment('d2', 'Doc_2.pdf'),
    ]);
    vi.mocked(sessionService.downloadAttachment).mockImplementation(
      (_, id) =>
        new Promise<Blob>((resolve) => {
          resolvers[id] = resolve;
        }),
    );
    URL.createObjectURL = vi.fn(() => 'blob:anexo');
    URL.revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    renderAttachments(false);
    const btn1 = await screen.findByRole('button', { name: 'Baixar Doc_1.pdf' });
    const btn2 = screen.getByRole('button', { name: 'Baixar Doc_2.pdf' });

    fireEvent.click(btn1);
    fireEvent.click(btn2);

    await waitFor(() => {
      expect(btn1).toBeDisabled();
      expect(btn2).toBeDisabled();
    });
    expect(btn1).toHaveAttribute('aria-busy', 'true');
    expect(btn2).toHaveAttribute('aria-busy', 'true');

    resolvers.d1(new Blob(['%PDF']));
    await waitFor(() => expect(btn1).toBeEnabled());
    expect(btn2).toBeDisabled();
    expect(btn2).toHaveAttribute('aria-busy', 'true');

    resolvers.d2(new Blob(['%PDF']));
    await waitFor(() => expect(btn2).toBeEnabled());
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
