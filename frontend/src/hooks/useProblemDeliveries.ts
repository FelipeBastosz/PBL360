import { useCallback, useEffect, useRef, useState } from 'react';
import { toApiError } from '@/services/apiError';
import { problemService } from '@/services/problem.service';
import { roomService } from '@/services/room.service';
import type { ProblemDeliveries, ProblemDelivery } from '@/types/problem';
import type { RoomStudent } from '@/types/room';
import { useAsyncAction } from './useAsyncAction';

type DeliveryData = { deliveries: ProblemDeliveries; students: RoomStudent[] };
type DeliveryState = { key: string; data: DeliveryData | null; error: string | null };

// Pending students only make sense to tutors, so only they need the room roster.
async function loadDeliveryData(
  roomId: string,
  problemId: string,
  withStudents: boolean,
): Promise<DeliveryData> {
  const [deliveries, students] = await Promise.all([
    problemService.listDeliveries(roomId, problemId),
    withStudents ? roomService.listStudents(roomId) : Promise.resolve<RoomStudent[]>([]),
  ]);
  return { deliveries, students };
}

function useDeliveryData(roomId: string, problemId: string, withStudents: boolean) {
  const requestKey = roomId && problemId ? `${roomId}:${problemId}:${withStudents}` : '';
  const [state, setState] = useState<DeliveryState | null>(null);
  const requestId = useRef(0);

  const fetchData = useCallback(() => {
    if (!requestKey) return;
    const id = ++requestId.current;
    loadDeliveryData(roomId, problemId, withStudents)
      .then((data) => {
        if (id === requestId.current) setState({ key: requestKey, data, error: null });
      })
      .catch((caught) => {
        if (id !== requestId.current) return;
        setState({ key: requestKey, data: null, error: toApiError(caught).message });
      });
  }, [requestKey, roomId, problemId, withStudents]);

  useEffect(() => {
    fetchData();
    return () => {
      requestId.current += 1;
    };
  }, [fetchData]);

  const refetch = useCallback(() => {
    setState(null);
    fetchData();
  }, [fetchData]);

  // A response or error for another problem must not show up while the new one loads.
  const current = state?.key === requestKey ? state : null;
  return { requestKey, current, isLoading: Boolean(requestKey) && !current, setState, refetch };
}

function useDeliverySubmit(
  roomId: string,
  problemId: string,
  requestKey: string,
  onSaved: (delivery: ProblemDelivery, key: string) => void,
) {
  const { run, isLoading, error, clearError } = useAsyncAction(problemService.registerDelivery);
  const [submittedKey, setSubmittedKey] = useState('');
  const inFlight = useRef(false);

  const submit = useCallback(
    async (url: string): Promise<boolean> => {
      // A fast double tap would send the link twice before the button re-renders disabled.
      if (inFlight.current) return false;
      inFlight.current = true;
      setSubmittedKey(requestKey);
      const result = await run(roomId, problemId, url.trim());
      inFlight.current = false;
      if (result.ok) onSaved(result.data, requestKey);
      return result.ok;
    },
    [run, roomId, problemId, requestKey, onSaved],
  );

  const submitError = error && submittedKey === requestKey ? error.message : null;
  return { submit, isSubmitting: isLoading, submitError, clearSubmitError: clearError };
}

export function useProblemDeliveries(roomId: string, problemId: string, isProfessor: boolean) {
  const { requestKey, current, isLoading, setState, refetch } = useDeliveryData(
    roomId,
    problemId,
    isProfessor,
  );
  // A send that settles after the student switched problems must not touch the new one.
  const handleSaved = useCallback(
    (saved: ProblemDelivery, key: string) =>
      setState((state) =>
        state?.key === key && state.data
          ? {
              ...state,
              data: { ...state.data, deliveries: { minhaEntregaId: saved.id, entregas: [saved] } },
            }
          : state,
      ),
    [setState],
  );
  const { submit, isSubmitting, submitError, clearSubmitError } = useDeliverySubmit(
    roomId,
    problemId,
    requestKey,
    handleSaved,
  );
  const data = current?.data;
  const deliveries = data?.deliveries.entregas ?? [];

  return {
    isLoading,
    error: current?.error ?? null,
    refetch,
    deliveries,
    students: data?.students ?? [],
    myDelivery: deliveries.find((item) => item.id === data?.deliveries.minhaEntregaId) ?? null,
    submit,
    isSubmitting,
    submitError,
    clearSubmitError,
  };
}
