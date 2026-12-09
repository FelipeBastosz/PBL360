import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memberRoomService } from '@/services/memberRoom.service';
import { problemService } from '@/services/problem.service';
import { sessionService } from '@/services/session.service';
import { usePokerHeading } from './usePokerHeading';

vi.mock('@/services/memberRoom.service', () => ({
  memberRoomService: { studentSession: vi.fn() },
}));
vi.mock('@/services/problem.service', () => ({ problemService: { getById: vi.fn() } }));
vi.mock('@/services/session.service', () => ({ sessionService: { getById: vi.fn() } }));

const params = { roomId: 'room-1', problemId: 'problem-1', sessionId: 'session-1' };

describe('usePokerHeading', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts with a generic heading', () => {
    vi.mocked(sessionService.getById).mockReturnValue(new Promise(() => undefined));
    vi.mocked(problemService.getById).mockReturnValue(new Promise(() => undefined));

    const { result } = renderHook(() => usePokerHeading({ ...params, isProfessor: true }));

    expect(result.current).toEqual({ sessionLabel: 'Sessão', subtitle: 'Sessão' });
  });

  it('builds the heading of a professor from the session and the problem', async () => {
    vi.mocked(sessionService.getById).mockResolvedValue({
      titulo: 'Abertura',
      data: '14-10-2026',
    } as Awaited<ReturnType<typeof sessionService.getById>>);
    vi.mocked(problemService.getById).mockResolvedValue({
      titulo: 'Dor torácica',
    } as Awaited<ReturnType<typeof problemService.getById>>);

    const { result } = renderHook(() => usePokerHeading({ ...params, isProfessor: true }));

    await waitFor(() => expect(result.current.sessionLabel).not.toBe('Sessão'));
    expect(result.current.subtitle).toBe(`${result.current.sessionLabel} · Dor torácica`);
  });

  it('builds the heading of a student from the student session', async () => {
    vi.mocked(memberRoomService.studentSession).mockResolvedValue({
      titulo: 'Abertura',
      data: '14-10-2026',
      problemaTitulo: 'Dor torácica',
    } as Awaited<ReturnType<typeof memberRoomService.studentSession>>);

    const { result } = renderHook(() => usePokerHeading({ ...params, isProfessor: false }));

    await waitFor(() => expect(result.current.subtitle).toContain('Dor torácica'));
    expect(memberRoomService.studentSession).toHaveBeenCalledWith('session-1');
  });

  it('does not load the professor data for a student', async () => {
    vi.mocked(memberRoomService.studentSession).mockResolvedValue({
      titulo: 'Abertura',
      data: '14-10-2026',
      problemaTitulo: 'Dor torácica',
    } as Awaited<ReturnType<typeof memberRoomService.studentSession>>);

    renderHook(() => usePokerHeading({ ...params, isProfessor: false }));

    await waitFor(() => expect(memberRoomService.studentSession).toHaveBeenCalled());
    expect(sessionService.getById).not.toHaveBeenCalled();
  });

  it('keeps the generic heading when loading fails', async () => {
    vi.mocked(memberRoomService.studentSession).mockRejectedValue(new Error('offline'));

    const { result } = renderHook(() => usePokerHeading({ ...params, isProfessor: false }));

    await waitFor(() => expect(memberRoomService.studentSession).toHaveBeenCalled());
    expect(result.current).toEqual({ sessionLabel: 'Sessão', subtitle: 'Sessão' });
  });

  it('ignores a heading that arrives after unmount', async () => {
    let resolve: (
      value: Awaited<ReturnType<typeof memberRoomService.studentSession>>,
    ) => void = () => undefined;
    vi.mocked(memberRoomService.studentSession).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );

    const { result, unmount } = renderHook(() =>
      usePokerHeading({ ...params, isProfessor: false }),
    );
    unmount();
    resolve({ titulo: 'Abertura', data: '14-10-2026', problemaTitulo: 'X' } as Awaited<
      ReturnType<typeof memberRoomService.studentSession>
    >);

    await Promise.resolve();
    expect(result.current.subtitle).toBe('Sessão');
  });
});
