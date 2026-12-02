import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as PokerSocketModule from '@/services/pokerSocket';

const { connectPokerSocket } = vi.hoisted(() => ({ connectPokerSocket: vi.fn() }));

vi.mock('@/services/pokerSocket', async (importOriginal) => ({
  ...(await importOriginal<typeof PokerSocketModule>()),
  connectPokerSocket,
}));

import { POKER_EVENTS } from '@/services/pokerSocket';
import { stub } from '@/testing/stub';
import { usePokerChannel, type PokerChannelHandlers } from './usePokerChannel';

function fakeSocket() {
  const listeners = new Map<string, (payload?: unknown) => void>();
  return {
    on: vi.fn((event: string, listener: (payload?: unknown) => void) => {
      listeners.set(event, listener);
    }),
    disconnect: vi.fn(),
    emit: (event: string, payload?: unknown) => listeners.get(event)?.(payload),
  };
}

describe('usePokerChannel', () => {
  let socket: ReturnType<typeof fakeSocket>;
  let handlers: { onEvent: ReturnType<typeof vi.fn>; onResync: ReturnType<typeof vi.fn> };

  const render = (sessionId = 'session-1', enabled = true) =>
    renderHook(({ id, on }) => usePokerChannel(id, on, stub<PokerChannelHandlers>(handlers)), {
      initialProps: { id: sessionId, on: enabled },
    });

  beforeEach(() => {
    vi.clearAllMocks();
    socket = fakeSocket();
    connectPokerSocket.mockReturnValue(socket);
    handlers = { onEvent: vi.fn(), onResync: vi.fn() };
  });

  it('does not connect while disabled', () => {
    render('session-1', false);

    expect(connectPokerSocket).not.toHaveBeenCalled();
  });

  it('does not connect without a session', () => {
    render('', true);

    expect(connectPokerSocket).not.toHaveBeenCalled();
  });

  it('connects to the session once enabled', () => {
    render('session-1', true);

    expect(connectPokerSocket.mock.calls).toEqual([['session-1']]);
  });

  it('starts as live', () => {
    const { result } = render();

    expect(result.current).toBe('live');
  });

  it('resyncs and goes live when the server confirms the connection', () => {
    const { result } = render();
    act(() => socket.emit('disconnect'));

    act(() => socket.emit('poker.conectado'));

    expect([result.current, handlers.onResync.mock.calls.length]).toEqual(['live', 1]);
  });

  it.each(['disconnect', 'connect_error'])('reports reconnecting on %s', (event) => {
    const { result } = render();

    act(() => socket.emit(event));

    expect(result.current).toBe('reconnecting');
  });

  it('reports an error when the server rejects the channel', () => {
    const { result } = render();

    act(() => socket.emit('poker.erro'));

    expect(result.current).toBe('error');
  });

  it.each(POKER_EVENTS)('forwards the %s event with its payload', (name) => {
    render();

    socket.emit(name, { rodadaId: 'round-1' });

    expect(handlers.onEvent.mock.calls).toEqual([[name, { rodadaId: 'round-1' }]]);
  });

  it('uses the latest handlers without reconnecting', () => {
    const { rerender } = render();
    const latest = { onEvent: vi.fn(), onResync: vi.fn() };
    handlers = latest;

    rerender({ id: 'session-1', on: true });
    socket.emit('poker.revelada', 1);

    expect([latest.onEvent.mock.calls.length, connectPokerSocket.mock.calls.length]).toEqual([
      1, 1,
    ]);
  });

  it('disconnects on unmount', () => {
    const { unmount } = render();

    unmount();

    expect(socket.disconnect).toHaveBeenCalledTimes(1);
  });

  it('reconnects when the session changes', () => {
    const { rerender } = render('session-1');

    rerender({ id: 'session-2', on: true });

    expect(connectPokerSocket.mock.calls).toEqual([['session-1'], ['session-2']]);
  });
});
