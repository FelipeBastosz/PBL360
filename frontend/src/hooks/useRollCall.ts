import { useCallback, useEffect, useState } from 'react';
import { sessionService } from '@/services/session.service';
import type { AttendanceStatus, RollCall, RollCallStudent } from '@/types/session';
import {
  boardFromRollCall,
  countTotals,
  hasChanges,
  savedBaseline,
  toAttendanceRecords,
  type RollCallBoard,
} from '@/utils/rollCallBoard';
import { useAsyncAction } from './useAsyncAction';

type RollCallState = { rollCall: RollCall; board: RollCallBoard; baseline: RollCallBoard };

const VALID_STATUSES = new Set<AttendanceStatus>([
  'PRESENTE',
  'ATRASADO',
  'JUSTIFICADO',
  'AUSENTE',
]);

const draftStorageKey = (sessionId: string) => `roll_call_draft_${sessionId}`;

function isValidDraftStudent(value: unknown): value is RollCallStudent {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<RollCallStudent>;
  const validSeat = item.lugar === null || typeof item.lugar === 'number';
  const validStatus = item.status === null || VALID_STATUSES.has(item.status as AttendanceStatus);
  return typeof item.alunoId === 'string' && validSeat && validStatus;
}

function isValidDraftBoard(value: unknown): value is RollCallBoard {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<RollCallBoard>;
  return (
    typeof candidate.seats === 'number' &&
    Array.isArray(candidate.students) &&
    candidate.students.every(isValidDraftStudent)
  );
}

function reconcileDraft(rollCall: RollCall, draft: RollCallBoard | null): RollCallBoard {
  if (!draft || draft.seats !== rollCall.lugares) return boardFromRollCall(rollCall);
  const byId = new Map(draft.students.map((student) => [student.alunoId, student]));
  const matchesAll =
    byId.size === rollCall.alunos.length &&
    rollCall.alunos.every((student) => byId.has(student.alunoId));
  if (!matchesAll) return boardFromRollCall(rollCall);
  return {
    seats: rollCall.lugares,
    students: rollCall.alunos.map((student) => {
      const saved = byId.get(student.alunoId)!;
      return {
        ...student,
        lugar: saved.lugar,
        status: saved.status,
        justificativa: saved.justificativa ?? null,
      };
    }),
  };
}

function consumeStoredDraft(sessionId: string): RollCallBoard | null {
  try {
    const key = draftStorageKey(sessionId);
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidDraftBoard(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredDraft(sessionId: string, board: RollCallBoard) {
  try {
    sessionStorage.setItem(draftStorageKey(sessionId), JSON.stringify(board));
  } catch {
    // ignore storage failures
  }
}

function clearStoredDraft(sessionId: string) {
  try {
    sessionStorage.removeItem(draftStorageKey(sessionId));
  } catch {
    // ignore storage failures
  }
}

const fromRollCall = (rollCall: RollCall, draft: RollCallBoard | null = null): RollCallState => ({
  rollCall,
  board: reconcileDraft(rollCall, draft),
  baseline: savedBaseline(rollCall),
});

function useRollCallLoader(sessionId: string) {
  const [state, setState] = useState<RollCallState | null>(null);
  const { run: load, isLoading, error } = useAsyncAction(sessionService.getRollCall);

  useEffect(() => {
    let active = true;
    load(sessionId).then((result) => {
      if (active && result.ok) {
        setState(fromRollCall(result.data, consumeStoredDraft(sessionId)));
      }
    });
    return () => {
      active = false;
    };
  }, [load, sessionId]);

  const currentState = state?.rollCall.sessaoId === sessionId ? state : null;
  return { currentState, setState, isLoading, error };
}

export function useRollCall(sessionId: string) {
  const { currentState, setState, isLoading, error } = useRollCallLoader(sessionId);
  const { run: save, isLoading: isSaving } = useAsyncAction(sessionService.saveRollCall);

  const change = useCallback(
    (update: (board: RollCallBoard) => RollCallBoard) => {
      setState((current) =>
        current?.rollCall.sessaoId === sessionId
          ? { ...current, board: update(current.board) }
          : current,
      );
    },
    [sessionId, setState],
  );

  const persist = useCallback(async () => {
    if (!currentState || countTotals(currentState.board).semRegistro > 0) return null;
    const result = await save(sessionId, toAttendanceRecords(currentState.board));
    if (result.ok) {
      clearStoredDraft(sessionId);
      setState(fromRollCall(result.data));
    }
    return result;
  }, [currentState, save, sessionId, setState]);

  const saveDraft = useCallback(() => {
    if (currentState && hasChanges(currentState.board, currentState.baseline)) {
      writeStoredDraft(sessionId, currentState.board);
    }
  }, [currentState, sessionId]);

  const clearDraft = useCallback(() => clearStoredDraft(sessionId), [sessionId]);

  return {
    rollCall: currentState?.rollCall ?? null,
    board: currentState?.board ?? null,
    isDirty: currentState ? hasChanges(currentState.board, currentState.baseline) : false,
    pendingCount: currentState ? countTotals(currentState.board).semRegistro : 0,
    change,
    persist,
    saveDraft,
    clearDraft,
    isLoading,
    isSaving,
    error,
  };
}
