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

  it('exposes load error and recovers on refetch', async () => {
    const item = aProblemAttachment();
    vi.mocked(problemService.listAttachments)
      .mockRejectedValueOnce(new ApiError(500, ['Erro ao carregar arquivos.']))
      .mockResolvedValueOnce([item]);

    const { result } = renderHook(() => useProblemAttachments('room-1', 'prob-1'));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBe('Erro ao carregar arquivos.');
    expect(result.current.attachments).toEqual([]);

    act(() => {
      result.current.refetch();
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.attachments).toEqual([item]);
  });

  it('rejects non-PDF and oversized files without calling the API', async () => {
    vi.mocked(problemService.listAttachments).mockResolvedValue([]);
    const { result } = renderHook(() => useProblemAttachments('room-1', 'prob-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const txtFile = new File(['texto'], 'notas.txt', { type: 'text/plain' });
    let error = await result.current.upload(txtFile);
    expect(error).toBe('Envie um arquivo PDF.');

    const largePdf = new File([new Uint8Array(MAX_ATTACHMENT_BYTES + 1)], 'grande.pdf', {
      type: 'application/pdf',
    });
    error = await result.current.upload(largePdf);
    expect(error).toBe('O arquivo deve ter no máximo 10 MB.');
    expect(problemService.uploadAttachment).not.toHaveBeenCalled();
  });

  it('uploads a PDF, tracks progress, and prepends it to the list', async () => {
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

    expect(result.current.isUploading).toBe(true);
    expect(result.current.uploadProgress).toBe(60);

    await act(async () => {
      pendingUpload.resolve(uploaded);
      await uploadPromise;
    });

    expect(result.current.isUploading).toBe(false);
    expect(result.current.uploadProgress).toBeNull();
    expect(result.current.attachments).toEqual([uploaded, existing]);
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

  it('downloads an attachment, tracks downloadingId, and handles download failures', async () => {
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
    expect(triggerBlobDownload).toHaveBeenCalledWith(blob, 'roteiro.pdf');

    vi.mocked(problemService.downloadAttachment).mockRejectedValueOnce(new Error('network'));
    vi.mocked(parseBlobError).mockResolvedValueOnce('Falha no download.');

    await act(async () => {
      downloadResult = await result.current.download(item);
    });

    expect(downloadResult).toBe('Falha no download.');
    expect(result.current.downloadingId).toBeNull();
  });

  it('deletes an attachment and preserves the list when deletion fails', async () => {
    const item = aProblemAttachment();
    vi.mocked(problemService.listAttachments).mockResolvedValue([item]);
    vi.mocked(problemService.deleteAttachment)
      .mockRejectedValueOnce(new ApiError(403, ['Você só pode excluir os anexos que você enviou.']))
      .mockResolvedValueOnce(undefined);

    const { result } = renderHook(() => useProblemAttachments('room-1', 'prob-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let message: string | null = null;
    await act(async () => {
      message = await result.current.remove(item);
    });

    expect(message).toBe('Você só pode excluir os anexos que você enviou.');
    expect(result.current.attachments).toEqual([item]);

    await act(async () => {
      message = await result.current.remove(item);
    });

    expect(message).toBeNull();
    expect(result.current.attachments).toEqual([]);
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
