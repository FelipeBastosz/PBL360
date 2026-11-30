import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiError';
import { problemService } from '@/services/problem.service';
import { roomService } from '@/services/room.service';
import type { ProblemDeliveries, ProblemDelivery } from '@/types/problem';
import type { RoomStudent } from '@/types/room';
import { useProblemDeliveries } from './useProblemDeliveries';

vi.mock('@/services/problem.service', () => ({
  problemService: { listDeliveries: vi.fn(), registerDelivery: vi.fn() },
}));
vi.mock('@/services/room.service', () => ({
  roomService: { listStudents: vi.fn() },
}));

const aDelivery = (overrides: Partial<ProblemDelivery> = {}): ProblemDelivery => ({
  id: 'delivery-1',
  url: 'https://drive.google.com/drive/folders/ana',
  enviadoPor: { id: 'student-1', nome: 'Ana Souza' },
  enviadoEm: '2026-11-20T10:00:00.000Z',
  ...overrides,
});

const ana: RoomStudent = {
  id: 'student-1',
  nome: 'Ana Souza',
  email: 'ana@discente.uefs.br',
  matricula: '20240101',
  dataEntrada: '2026-11-01T10:00:00.000Z',
};

const renderStudentHook = () =>
  renderHook(() => useProblemDeliveries('room-1', 'problem-1', false));

describe('useProblemDeliveries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads only the student own delivery state without asking for the room roster', async () => {
    vi.mocked(problemService.listDeliveries).mockResolvedValue({
      minhaEntregaId: null,
      entregas: [],
    });

    const { result } = renderStudentHook();

    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.myDelivery).toBeNull();
    expect(problemService.listDeliveries).toHaveBeenCalledWith('room-1', 'problem-1');
    expect(roomService.listStudents).not.toHaveBeenCalled();
  });

  it('loads deliveries and room students for the professor', async () => {
    const delivery = aDelivery();
    vi.mocked(problemService.listDeliveries).mockResolvedValue({
      minhaEntregaId: null,
      entregas: [delivery],
    });
    vi.mocked(roomService.listStudents).mockResolvedValue([ana]);

    const { result } = renderHook(() => useProblemDeliveries('room-1', 'problem-1', true));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.deliveries).toEqual([delivery]);
    expect(result.current.students).toEqual([ana]);
    expect(roomService.listStudents).toHaveBeenCalledWith('room-1');
  });

  it('marks the student delivery only after the API confirms it', async () => {
    vi.mocked(problemService.listDeliveries).mockResolvedValue({
      minhaEntregaId: null,
      entregas: [],
    });
    const saved = aDelivery({ id: 'delivery-2', url: 'https://github.com/uefs/entrega' });
    vi.mocked(problemService.registerDelivery).mockResolvedValue(saved);
    const { result } = renderStudentHook();
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let ok = false;
    await act(async () => {
      ok = await result.current.submit('  https://github.com/uefs/entrega  ');
    });

    expect(ok).toBe(true);
    expect(problemService.registerDelivery).toHaveBeenCalledWith(
      'room-1',
      'problem-1',
      'https://github.com/uefs/entrega',
    );
    expect(result.current.myDelivery).toEqual(saved);
  });

  it('keeps the previous delivery and exposes the error when sending fails', async () => {
    const previous = aDelivery();
    vi.mocked(problemService.listDeliveries).mockResolvedValue({
      minhaEntregaId: previous.id,
      entregas: [previous],
    });
    vi.mocked(problemService.registerDelivery).mockRejectedValue(
      new ApiError(400, ['Informe uma URL HTTPS válida para a entrega.']),
    );
    const { result } = renderStudentHook();
    await waitFor(() => expect(result.current.myDelivery).toEqual(previous));

    let ok = true;
    await act(async () => {
      ok = await result.current.submit('https://192.168.0.1/entrega');
    });

    expect(ok).toBe(false);
    expect(result.current.myDelivery).toEqual(previous);
    expect(result.current.submitError).toBe('Informe uma URL HTTPS válida para a entrega.');
  });

  it('ignores a second send while the first one is still running', async () => {
    vi.mocked(problemService.listDeliveries).mockResolvedValue({
      minhaEntregaId: null,
      entregas: [],
    });
    let resolveSend: (delivery: ProblemDelivery) => void = () => undefined;
    vi.mocked(problemService.registerDelivery).mockReturnValue(
      new Promise((resolve) => {
        resolveSend = resolve;
      }),
    );
    const { result } = renderStudentHook();
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let first: Promise<boolean> = Promise.resolve(false);
    let second = true;
    await act(async () => {
      first = result.current.submit('https://github.com/uefs/entrega');
      second = await result.current.submit('https://github.com/uefs/entrega');
    });
    await act(async () => {
      resolveSend(aDelivery());
      await first;
    });

    expect(second).toBe(false);
    expect(problemService.registerDelivery).toHaveBeenCalledTimes(1);
  });

  it('shows the load error and recovers on retry', async () => {
    vi.mocked(problemService.listDeliveries)
      .mockRejectedValueOnce(new ApiError(500, ['Erro interno no servidor.']))
      .mockResolvedValueOnce({ minhaEntregaId: null, entregas: [] });
    const { result } = renderStudentHook();

    await waitFor(() => expect(result.current.error).toBe('Erro interno no servidor.'));
    expect(result.current.isLoading).toBe(false);

    act(() => result.current.refetch());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(problemService.listDeliveries).toHaveBeenCalledTimes(2);
  });

  describe('when the student switches to another problem', () => {
    const renderSwitchableHook = () =>
      renderHook(({ problemId }) => useProblemDeliveries('room-1', problemId, false), {
        initialProps: { problemId: 'problem-1' },
      });

    it('drops a late response from the previous problem', async () => {
      const stale = aDelivery({ id: 'stale', url: 'https://github.com/uefs/antigo' });
      let resolveFirst: (value: ProblemDeliveries) => void = () => undefined;
      vi.mocked(problemService.listDeliveries)
        .mockReturnValueOnce(
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
        )
        .mockResolvedValueOnce({ minhaEntregaId: null, entregas: [] });
      const { result, rerender } = renderSwitchableHook();

      rerender({ problemId: 'problem-2' });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      await act(async () => {
        resolveFirst({ minhaEntregaId: stale.id, entregas: [stale] });
      });

      expect(result.current.myDelivery).toBeNull();
      expect(result.current.deliveries).toEqual([]);
    });

    it('drops a late load error from the previous problem', async () => {
      let rejectFirst: (error: unknown) => void = () => undefined;
      vi.mocked(problemService.listDeliveries)
        .mockReturnValueOnce(
          new Promise((_, reject) => {
            rejectFirst = reject;
          }),
        )
        .mockResolvedValueOnce({ minhaEntregaId: null, entregas: [] });
      const { result, rerender } = renderSwitchableHook();

      rerender({ problemId: 'problem-2' });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      await act(async () => {
        rejectFirst(new ApiError(500, ['Erro interno no servidor.']));
      });

      expect(result.current.error).toBeNull();
    });

    it('keeps a send that settles later out of the new problem', async () => {
      vi.mocked(problemService.listDeliveries).mockResolvedValue({
        minhaEntregaId: null,
        entregas: [],
      });
      let resolveSend: (delivery: ProblemDelivery) => void = () => undefined;
      vi.mocked(problemService.registerDelivery).mockReturnValue(
        new Promise((resolve) => {
          resolveSend = resolve;
        }),
      );
      const { result, rerender } = renderSwitchableHook();
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      let pending: Promise<boolean> = Promise.resolve(false);
      act(() => {
        pending = result.current.submit('https://github.com/uefs/entrega');
      });
      rerender({ problemId: 'problem-2' });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      await act(async () => {
        resolveSend(aDelivery());
        await pending;
      });

      expect(result.current.myDelivery).toBeNull();
    });

    it('does not carry the send error over to the new problem', async () => {
      vi.mocked(problemService.listDeliveries).mockResolvedValue({
        minhaEntregaId: null,
        entregas: [],
      });
      vi.mocked(problemService.registerDelivery).mockRejectedValue(
        new ApiError(0, ['Não foi possível conectar ao servidor.']),
      );
      const { result, rerender } = renderSwitchableHook();
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      await act(async () => {
        await result.current.submit('https://github.com/uefs/entrega');
      });
      expect(result.current.submitError).toBe('Não foi possível conectar ao servidor.');

      rerender({ problemId: 'problem-2' });

      expect(result.current.submitError).toBeNull();
    });
  });

  it('clears the send error on request', async () => {
    vi.mocked(problemService.listDeliveries).mockResolvedValue({
      minhaEntregaId: null,
      entregas: [],
    });
    vi.mocked(problemService.registerDelivery).mockRejectedValue(
      new ApiError(0, ['Não foi possível conectar ao servidor.']),
    );
    const { result } = renderStudentHook();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => {
      await result.current.submit('https://github.com/uefs/entrega');
    });

    act(() => result.current.clearSubmitError());

    expect(result.current.submitError).toBeNull();
  });
});
