import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/authContext';
import { ToastProvider } from '@/contexts/ToastProvider';
import { MAX_ATTACHMENT_BYTES } from '@/hooks/useSessionAttachments';
import { ApiError } from '@/services/apiError';
import { problemService } from '@/services/problem.service';
import { studentUser, tutorUser } from '@/testing/renderApp';
import type { UserResponse } from '@/types/auth';
import type { ProblemAttachment } from '@/types/problem';
import { parseBlobError, triggerBlobDownload } from '@/utils/download';
import { ProblemAttachmentsSection } from './ProblemAttachmentsSection';

vi.mock('@/services/problem.service', () => ({
  problemService: {
    listAttachments: vi.fn(),
    uploadAttachment: vi.fn(),
    downloadAttachment: vi.fn(),
    deleteAttachment: vi.fn(),
  },
}));

vi.mock('@/utils/download', () => ({
  triggerBlobDownload: vi.fn(),
  parseBlobError: vi.fn(),
}));

const makeAttachment = (
  id: string,
  nomeArquivo: string,
  minutesAgo = 120,
  enviadoPor = { id: tutorUser.id, nome: tutorUser.nome },
): ProblemAttachment => ({
  id,
  nomeArquivo,
  tipo: 'application/pdf',
  tamanho: 2048,
  enviadoPor,
  enviadoEm: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderSection(user: UserResponse = tutorUser) {
  return render(
    <AuthContext.Provider value={{ user, isAuthenticated: true, login: vi.fn(), logout: vi.fn() }}>
      <ToastProvider>
        <ProblemAttachmentsSection roomId="room-1" problemId="prob-1" />
      </ToastProvider>
    </AuthContext.Provider>,
  );
}

const pickFile = (file: File) =>
  fireEvent.change(screen.getByLabelText('Arquivo PDF do problema'), {
    target: { files: [file] },
  });

describe('ProblemAttachmentsSection', () => {
  beforeEach(() => {
    vi.mocked(problemService.listAttachments).mockResolvedValue([
      makeAttachment('att-1', 'Roteiro_PBL.pdf'),
    ]);
  });

  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it('shows loading spinner while fetching and then lists files with count', async () => {
    const pending = deferred<ProblemAttachment[]>();
    vi.mocked(problemService.listAttachments).mockReturnValueOnce(pending.promise);

    renderSection();

    expect(
      screen.getByRole('status', { name: 'Carregando arquivos do problema' }),
    ).toBeInTheDocument();

    pending.resolve([makeAttachment('att-1', 'Roteiro_PBL.pdf')]);

    expect(await screen.findByText('Roteiro_PBL.pdf')).toBeInTheDocument();
    expect(screen.getByText('Enviado por Carlos • Há 2 horas')).toBeInTheDocument();
    expect(screen.getByText('1 arquivo')).toBeInTheDocument();
  });

  it('renders empty state when no files are published', async () => {
    vi.mocked(problemService.listAttachments).mockResolvedValueOnce([]);

    renderSection();

    expect(await screen.findByText('Nenhum arquivo publicado neste problema.')).toBeInTheDocument();
    expect(screen.getByText('0 arquivos')).toBeInTheDocument();
  });

  it('renders error alert and recovers when clicking "Tentar novamente"', async () => {
    vi.mocked(problemService.listAttachments)
      .mockRejectedValueOnce(new ApiError(500, ['Erro ao carregar arquivos.']))
      .mockResolvedValueOnce([makeAttachment('att-1', 'Roteiro_PBL.pdf')]);

    renderSection();

    expect(await screen.findByText('Erro ao carregar arquivos.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Roteiro_PBL.pdf')).toBeInTheDocument();
  });

  it('uploads a PDF with progress indicator and allows student upload per contract', async () => {
    const pendingUpload = deferred<ProblemAttachment>();
    vi.mocked(problemService.uploadAttachment).mockImplementation((_r, _p, _f, onProgress) => {
      onProgress?.(65);
      return pendingUpload.promise;
    });

    renderSection(studentUser);
    await screen.findByText('Roteiro_PBL.pdf');

    const file = new File(['%PDF-1.4'], 'Material_Aluno.pdf', { type: 'application/pdf' });
    pickFile(file);

    const progress = await screen.findByRole('progressbar', { name: 'Progresso do envio' });
    expect(progress).toHaveAttribute('aria-valuenow', '65');
    expect(screen.getByText('Enviando... 65%')).toBeInTheDocument();

    pendingUpload.resolve(
      makeAttachment('att-2', 'Material_Aluno.pdf', 0, {
        id: studentUser.id,
        nome: studentUser.nome,
      }),
    );

    expect(await screen.findByText('Arquivo publicado.')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Material_Aluno.pdf');
    expect(screen.getByText('2 arquivos')).toBeInTheDocument();
  });

  it('rejects non-PDF and > 10 MB files without calling the API', async () => {
    renderSection();
    await screen.findByText('Roteiro_PBL.pdf');

    pickFile(new File(['texto'], 'anotacoes.txt', { type: 'text/plain' }));
    expect(await screen.findByText('Envie um arquivo PDF.')).toBeInTheDocument();

    const hugeFile = new File(['%PDF'], 'enorme.pdf', { type: 'application/pdf' });
    Object.defineProperty(hugeFile, 'size', { value: MAX_ATTACHMENT_BYTES + 1 });
    pickFile(hugeFile);

    expect(await screen.findByText('O arquivo deve ter no máximo 10 MB.')).toBeInTheDocument();
    expect(problemService.uploadAttachment).not.toHaveBeenCalled();
  });

  it('downloads an attachment and shows error toast if download fails', async () => {
    const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    vi.mocked(problemService.downloadAttachment)
      .mockResolvedValueOnce(blob)
      .mockRejectedValueOnce(new Error('fail'));
    vi.mocked(parseBlobError).mockResolvedValueOnce('Erro ao baixar arquivo.');

    renderSection(studentUser);

    fireEvent.click(await screen.findByRole('button', { name: 'Baixar Roteiro_PBL.pdf' }));
    await waitFor(() => expect(triggerBlobDownload).toHaveBeenCalledWith(blob, 'Roteiro_PBL.pdf'));

    fireEvent.click(screen.getByRole('button', { name: 'Baixar Roteiro_PBL.pdf' }));
    expect(await screen.findByText('Erro ao baixar arquivo.')).toBeInTheDocument();
  });

  it('allows student to delete only own files and tutor to delete any file', async () => {
    const studentMine = makeAttachment('att-2', 'Meu_Arquivo.pdf', 5, {
      id: studentUser.id,
      nome: studentUser.nome,
    });
    const tutorFile = makeAttachment('att-1', 'Roteiro_PBL.pdf');
    vi.mocked(problemService.listAttachments).mockResolvedValueOnce([studentMine, tutorFile]);
    vi.mocked(problemService.deleteAttachment).mockResolvedValue(undefined);

    renderSection(studentUser);

    expect(
      await screen.findByRole('button', { name: 'Excluir Meu_Arquivo.pdf' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Excluir Roteiro_PBL.pdf' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Excluir Meu_Arquivo.pdf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(problemService.deleteAttachment).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Excluir Meu_Arquivo.pdf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));

    expect(await screen.findByText('Arquivo excluído.')).toBeInTheDocument();
    expect(problemService.deleteAttachment).toHaveBeenCalledWith('room-1', 'prob-1', 'att-2');

    cleanup();
    vi.mocked(problemService.listAttachments).mockResolvedValueOnce([studentMine]);
    renderSection(tutorUser);

    fireEvent.click(await screen.findByRole('button', { name: 'Excluir Meu_Arquivo.pdf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(screen.queryByText('Meu_Arquivo.pdf')).not.toBeInTheDocument());
  });
});
