import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { usePokerChannel } = vi.hoisted(() => ({ usePokerChannel: vi.fn() }));

vi.mock('./usePokerChannel', () => ({ usePokerChannel }));
vi.mock('@/services/planningPoker.service', () => ({
  planningPokerService: { getState: vi.fn() },
}));

import { ApiError } from '@/services/apiError';
import { planningPokerService } from '@/services/planningPoker.service';
import { stub } from '@/testing/stub';
import type { PlanningPokerState } from '@/types/planningPoker';
import { usePlanningPoker } from './usePlanningPoker';

const getState = vi.mocked(planningPokerService.getState);

const stateWithRound = stub<PlanningPokerState>({
  rodadaAtual: {
    rodadaId: 'round-1',
    votaram: 0,
    lugaresQueVotaram: [],
    mesa: [
      { lugar: 1, votou: false },
      { lugar: 2, votou: false },
    ],
  },
});

const channelArgs = () => {
  const call = usePokerChannel.mock.calls[usePokerChannel.mock.calls.length - 1] as [
    string,
    boolean,
    { onEvent: (name: string, payload: unknown) => void; onResync: () => void },
  ];
  return { sessionId: call[0], enabled: call[1], handlers: call[2] };
};

describe('usePlanningPoker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePokerChannel.mockReturnValue('live');
    getState.mockResolvedValue(stateWithRound);
  });

  it('loads the state of the session', async () => {
    const { result } = renderHook(() => usePlanningPoker('session-1'));

    await waitFor(() => expect(result.current.state).toEqual(stateWithRound));
    expect(getState).toHaveBeenCalledWith('session-1');
  });

  it('exposes the connection reported by the channel', async () => {
    usePokerChannel.mockReturnValue('reconnecting');

    const { result } = renderHook(() => usePlanningPoker('session-1'));

    await waitFor(() => expect(result.current.state).not.toBeNull());
    expect(result.current.connection).toBe('reconnecting');
  });

  it('marks the poker as closed when the session has none', async () => {
    getState.mockRejectedValue(new ApiError(404, ['Não encontrado']));

    const { result } = renderHook(() => usePlanningPoker('session-1'));

    await waitFor(() => expect(result.current.isClosed).toBe(true));
    expect(result.current.state).toBeNull();
  });

  it('exposes the error when the state cannot be loaded', async () => {
    getState.mockRejectedValue(new ApiError(500, ['Falhou']));

    const { result } = renderHook(() => usePlanningPoker('session-1'));

    await waitFor(() => expect(result.current.loadError?.status).toBe(500));
    expect(result.current.isClosed).toBe(false);
  });

  it('clears the load error after a successful refresh', async () => {
    getState.mockRejectedValueOnce(new ApiError(500, ['Falhou']));
    const { result } = renderHook(() => usePlanningPoker('session-1'));
    await waitFor(() => expect(result.current.loadError).not.toBeNull());

    await act(() => result.current.refresh());

    expect(result.current.loadError).toBeNull();
  });

  it('keeps the channel off until the state is loaded', async () => {
    const { result } = renderHook(() => usePlanningPoker('session-1'));
    expect(channelArgs().enabled).toBe(false);

    await waitFor(() => expect(result.current.state).not.toBeNull());

    expect(channelArgs().enabled).toBe(true);
  });

  it('turns the channel off once the poker is closed', async () => {
    const { result } = renderHook(() => usePlanningPoker('session-1'));
    await waitFor(() => expect(result.current.state).not.toBeNull());

    act(() => channelArgs().handlers.onEvent('poker.encerrado', {}));

    await waitFor(() => expect(result.current.isClosed).toBe(true));
    expect(channelArgs().enabled).toBe(false);
  });

  it('applies the votes of the current round without reloading', async () => {
    const { result } = renderHook(() => usePlanningPoker('session-1'));
    await waitFor(() => expect(result.current.state).not.toBeNull());

    act(() =>
      channelArgs().handlers.onEvent('poker.voto_registrado', {
        rodadaId: 'round-1',
        votaram: 1,
        esperados: 2,
        lugaresQueVotaram: [2],
      }),
    );

    expect(result.current.state?.rodadaAtual?.mesa).toEqual([
      { lugar: 1, votou: false },
      { lugar: 2, votou: true },
    ]);
    expect(getState).toHaveBeenCalledTimes(1);
  });

  it('ignores the votes of another round', async () => {
    const { result } = renderHook(() => usePlanningPoker('session-1'));
    await waitFor(() => expect(result.current.state).not.toBeNull());

    act(() =>
      channelArgs().handlers.onEvent('poker.voto_registrado', {
        rodadaId: 'round-9',
        votaram: 1,
        esperados: 2,
        lugaresQueVotaram: [2],
      }),
    );

    expect(result.current.state).toEqual(stateWithRound);
  });

  it('ignores votes while no round is open', async () => {
    getState.mockResolvedValue(stub<PlanningPokerState>({ rodadaAtual: null }));
    const { result } = renderHook(() => usePlanningPoker('session-1'));
    await waitFor(() => expect(result.current.state).not.toBeNull());

    act(() =>
      channelArgs().handlers.onEvent('poker.voto_registrado', {
        rodadaId: 'round-1',
        votaram: 1,
        esperados: 2,
        lugaresQueVotaram: [1],
      }),
    );

    expect(result.current.state?.rodadaAtual).toBeNull();
  });

  it('ignores votes before the state is loaded', () => {
    getState.mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() => usePlanningPoker('session-1'));

    act(() =>
      channelArgs().handlers.onEvent('poker.voto_registrado', {
        rodadaId: 'round-1',
        votaram: 1,
        esperados: 2,
        lugaresQueVotaram: [1],
      }),
    );

    expect(result.current.state).toBeNull();
  });

  it('reloads the state on any other event', async () => {
    const { result } = renderHook(() => usePlanningPoker('session-1'));
    await waitFor(() => expect(result.current.state).not.toBeNull());

    await act(async () => channelArgs().handlers.onEvent('poker.revelada', {}));

    await waitFor(() => expect(getState).toHaveBeenCalledTimes(2));
  });

  it('reloads the state when the channel asks for a resync', async () => {
    const { result } = renderHook(() => usePlanningPoker('session-1'));
    await waitFor(() => expect(result.current.state).not.toBeNull());

    await act(async () => channelArgs().handlers.onResync());

    await waitFor(() => expect(getState).toHaveBeenCalledTimes(2));
  });
});
