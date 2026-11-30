import { useCallback, useEffect, useState } from 'react';
import { sessionService } from '@/services/session.service';
import type { RollCall } from '@/types/session';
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

const draftStorageKey = (sessionId: string) => `roll_call_draft_${sessionId}`;

function isValidDraftBoard(value: unknown): value is RollCallBoard {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<RollCallBoard>;
  return typeof candidate.seats === 'number' && Array.isArray(candidate.students);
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
  board: draft ?? boardFromRollCall(rollCall),
  baseline: savedBaseline(rollCall),
});

export function useRollCall(sessionId: string) {
  const [state, setState] = useState<RollCallState | null>(null);
  const { run: load, isLoading, error } = useAsyncAction(sessionService.getRollCall);
  const { run: save, isLoading: isSaving } = useAsyncAction(sessionService.saveRollCall);

  useEffect(() => {
    load(sessionId).then((result) => {
      if (result.ok) setState(fromRollCall(result.data, consumeStoredDraft(sessionId)));
    });
  }, [load, sessionId]);

  const change = useCallback((update: (board: RollCallBoard) => RollCallBoard) => {
    setState((current) => current && { ...current, board: update(current.board) });
  }, []);

  const persist = useCallback(async () => {
    if (!state || countTotals(state.board).semRegistro > 0) return null;
    const result = await save(sessionId, toAttendanceRecords(state.board));
    if (result.ok) {
      clearStoredDraft(sessionId);
      setState(fromRollCall(result.data));
    }
    return result;
  }, [save, sessionId, state]);

  const saveDraft = useCallback(() => {
    if (state && hasChanges(state.board, state.baseline)) writeStoredDraft(sessionId, state.board);
  }, [sessionId, state]);

  const clearDraft = useCallback(() => clearStoredDraft(sessionId), [sessionId]);

  return {
    rollCall: state?.rollCall ?? null,
    board: state?.board ?? null,
    isDirty: state ? hasChanges(state.board, state.baseline) : false,
    pendingCount: state ? countTotals(state.board).semRegistro : 0,
    change,
    persist,
    saveDraft,
    clearDraft,
    isLoading,
    isSaving,
    error,
  };
}
