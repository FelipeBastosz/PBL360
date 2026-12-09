import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiError';
import { problemService } from '@/services/problem.service';
import type { ProblemAttachment } from '@/types/problem';
import { parseBlobError, triggerBlobDownload } from '@/utils/download';
import { useProblemAttachments } from './useProblemAttachments';
import { MAX_ATTACHMENT_BYTES } from './useSessionAttachments';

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

const aProblemAttachment = (overrides: Partial<ProblemAttachment> = {}): ProblemAttachment => ({
  id: 'att-1',
  nomeArquivo: 'roteiro.pdf',
  tipo: 'application/pdf',
  tamanho: 2048,
  enviadoPor: { id: 'tutor-1', nome: 'Carlos Mendes' },
  enviadoEm: '2026-09-01T10:00:00.000Z',
  ...overrides,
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

describe('useProblemAttachments', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads problem attachments on mount', async () => {
    const item = aProblemAttachment();
    vi.mocked(problemService.listAttachments).mockResolvedValue([item]);

    const { result } = renderHook(() => useProblemAttachments('room-1', 'prob-1'));

    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.attachments).toEqual([item]);
    expect(result.current.error).toBeNull();
    expect(problemService.listAttachments).toHaveBeenCalledWith('room-1', 'prob-1');
  });

  it('recovers from a load error on refetch', async () => {
    const item = aProblemAttachment();
    vi.mocked(problemService.listAttachments)
      .mockRejectedValueOnce(new ApiError(500, ['Erro ao carregar arquivos.']))
      .mockResolvedValueOnce([item]);

    const { result } = renderHook(() => useProblemAttachments('room-1', 'prob-1'));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toMatchObject({ error: 'Erro ao carregar arquivos.', attachments: [] });

    act(() => {
      result.current.refetch();
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toMatchObject({ error: null, attachments: [item] });
  });

  it.each([
    {
      reason: 'non-PDF',
      file: new File(['texto'], 'notas.txt', { type: 'text/plain' }),
      message: 'Envie um arquivo PDF.',
    },
    {
      reason: 'oversized',
      file: new File([new Uint8Array(MAX_ATTACHMENT_BYTES + 1)], 'grande.pdf', {
        type: 'application/pdf',
      }),
      message: 'O arquivo deve ter no máximo 10 MB.',
    },
  ])('rejects $reason files without calling the API', async ({ file, message }) => {
    vi.mocked(problemService.listAttachments).mockResolvedValue([]);
    const { result } = renderHook(() => useProblemAttachments('room-1', 'prob-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const error = await result.current.upload(file);

    expect(error).toBe(message);
    expect(vi.mocked(problemService.uploadAttachment).mock.calls).toEqual([]);
  });

  it('prepends the uploaded PDF to the list while tracking its progress', async () => {
    const existing = aProblemAttachment({ id: 'att-1', nomeArquivo: 'antigo.pdf' });
    const uploaded = aProblemAttachment({ id: 'att-2', nomeArquivo: 'novo.pdf' });
    const pendingUpload = deferred<ProblemAttachment>();
    vi.mocked(problemService.listAttachments).mockResolvedValue([existing]);
    vi.mocked(problemService.uploadAttachment).mockImplementation((_r, _p, _f, onProgress) => {
      onProgress?.(60);
      return pendingUpload.promise;
    });

    const { result } = renderHook(() => useProblemAttachments('room-1', 'prob-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const file = new File(['%PDF-1.4'], 'novo.pdf', { type: 'application/pdf' });
    let uploadPromise!: Promise<string | null>;
    act(() => {
      uploadPromise = result.current.upload(file);
    });

    expect(result.current).toMatchObject({ isUploading: true, uploadProgress: 60 });

    await act(async () => {
      pendingUpload.resolve(uploaded);
      await uploadPromise;
    });

    expect(result.current).toMatchObject({
      isUploading: false,
      uploadProgress: null,
      attachments: [uploaded, existing],
    });
  });

  it('returns an error message when upload fails', async () => {
    vi.mocked(problemService.listAttachments).mockResolvedValue([]);
    vi.mocked(problemService.uploadAttachment).mockRejectedValue(
      new ApiError(400, ['Arquivo inválido.']),
    );

    const { result } = renderHook(() => useProblemAttachments('room-1', 'prob-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const file = new File(['%PDF-1.4'], 'invalido.pdf', { type: 'application/pdf' });
    let message: string | null = null;
    await act(async () => {
      message = await result.current.upload(file);
    });

    expect(message).toBe('Arquivo inválido.');
    expect(result.current.isUploading).toBe(false);
    expect(result.current.uploadProgress).toBeNull();
  });

  it('downloads an attachment while tracking its downloadingId', async () => {
    const item = aProblemAttachment();
    const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    const pendingDownload = deferred<Blob>();
    vi.mocked(problemService.listAttachments).mockResolvedValue([item]);
    vi.mocked(problemService.downloadAttachment).mockReturnValueOnce(pendingDownload.promise);

    const { result } = renderHook(() => useProblemAttachments('room-1', 'prob-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let downloadPromise!: Promise<string | null>;
    act(() => {
      downloadPromise = result.current.download(item);
    });

    expect(result.current.downloadingId).toBe('att-1');

    let downloadResult: string | null = 'unset';
    await act(async () => {
      pendingDownload.resolve(blob);
      downloadResult = await downloadPromise;
    });

    expect(downloadResult).toBeNull();
    expect(result.current.downloadingId).toBeNull();
    expect(vi.mocked(triggerBlobDownload).mock.calls).toEqual([[blob, 'roteiro.pdf']]);
  });

  it('returns the parsed error message when a download fails', async () => {
    const item = aProblemAttachment();
    vi.mocked(problemService.listAttachments).mockResolvedValue([item]);
    vi.mocked(problemService.downloadAttachment).mockRejectedValueOnce(new Error('network'));
    vi.mocked(parseBlobError).mockResolvedValueOnce('Falha no download.');

    const { result } = renderHook(() => useProblemAttachments('room-1', 'prob-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let downloadResult: string | null = 'unset';
    await act(async () => {
      downloadResult = await result.current.download(item);
    });

    expect(downloadResult).toBe('Falha no download.');
    expect(result.current.downloadingId).toBeNull();
  });

  describe('remove', () => {
    async function renderWithOneAttachment(item: ProblemAttachment) {
      vi.mocked(problemService.listAttachments).mockResolvedValue([item]);
      const rendered = renderHook(() => useProblemAttachments('room-1', 'prob-1'));
      await waitFor(() => expect(rendered.result.current.isLoading).toBe(false));
      return rendered.result;
    }

    it('keeps the list with the API message when deletion fails', async () => {
      const item = aProblemAttachment();
      vi.mocked(problemService.deleteAttachment).mockRejectedValueOnce(
        new ApiError(403, ['Você só pode excluir os anexos que você enviou.']),
      );
      const result = await renderWithOneAttachment(item);

      let message: string | null = null;
      await act(async () => {
        message = await result.current.remove(item);
      });

      expect(message).toBe('Você só pode excluir os anexos que você enviou.');
      expect(result.current.attachments).toEqual([item]);
    });

    it('drops the attachment from the list once deletion succeeds', async () => {
      const item = aProblemAttachment();
      vi.mocked(problemService.deleteAttachment).mockResolvedValueOnce(undefined);
      const result = await renderWithOneAttachment(item);

      let message: string | null = 'unset';
      await act(async () => {
        message = await result.current.remove(item);
      });

      expect(message).toBeNull();
      expect(result.current.attachments).toEqual([]);
    });
  });

  it('ignores stale list responses when problemId changes mid-request', async () => {
    const prob1Request = deferred<ProblemAttachment[]>();
    const prob2Item = aProblemAttachment({ id: 'att-2', nomeArquivo: 'prob2.pdf' });

    vi.mocked(problemService.listAttachments)
      .mockReturnValueOnce(prob1Request.promise)
      .mockResolvedValueOnce([prob2Item]);

    const { result, rerender } = renderHook(
      ({ problemId }) => useProblemAttachments('room-1', problemId),
      { initialProps: { problemId: 'prob-1' } },
    );

    rerender({ problemId: 'prob-2' });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.attachments).toEqual([prob2Item]);

    await act(async () => {
      prob1Request.resolve([aProblemAttachment({ id: 'att-1', nomeArquivo: 'prob1.pdf' })]);
      await prob1Request.promise;
    });

    expect(result.current.attachments).toEqual([prob2Item]);
  });
});
