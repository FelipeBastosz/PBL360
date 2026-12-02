import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { io, getToken } = vi.hoisted(() => ({ io: vi.fn(), getToken: vi.fn() }));

vi.mock('socket.io-client', () => ({ io }));
vi.mock('./sessionStore', () => ({ sessionStore: { getToken } }));

import { connectPokerSocket, POKER_EVENTS } from './pokerSocket';

describe('pokerSocket', () => {
  beforeEach(() => {
    io.mockReturnValue({ id: 'socket' });
    getToken.mockReturnValue('jwt-token');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('lists the poker events published by the server', () => {
    expect(POKER_EVENTS).toEqual([
      'poker.rodada_aberta',
      'poker.voto_registrado',
      'poker.revelada',
      'poker.decidida',
      'poker.rodada_cancelada',
      'poker.fila_atualizada',
      'poker.encerrado',
    ]);
  });

  it('returns the socket created by socket.io', () => {
    expect(connectPokerSocket('session-1')).toEqual({ id: 'socket' });
  });

  it('authenticates with the session token and the session id', () => {
    connectPokerSocket('session-1');

    expect(io).toHaveBeenCalledWith(expect.any(String), {
      auth: { token: 'jwt-token', sessaoId: 'session-1' },
      transports: ['websocket'],
      reconnectionDelayMax: 3000,
    });
  });

  it('connects to the poker namespace of the page origin by default', () => {
    vi.stubEnv('VITE_API_URL', '/api');

    connectPokerSocket('session-1');

    expect(io.mock.calls[0]?.[0]).toBe(`${window.location.origin}/poker`);
  });

  it('connects to the origin of an absolute API url', () => {
    vi.stubEnv('VITE_API_URL', 'https://api.example.com/api');

    connectPokerSocket('session-1');

    expect(io.mock.calls[0]?.[0]).toBe('https://api.example.com/poker');
  });
});
