import { useCallback, useEffect, useRef, useState } from 'react';
import { problemService } from '@/services/problem.service';
import { roomService } from '@/services/room.service';
import type { ProblemDeliveries, ProblemDelivery } from '@/types/problem';
import type { RoomStudent } from '@/types/room';
import { useAsyncAction } from './useAsyncAction';

type DeliveryData = { deliveries: ProblemDeliveries; students: RoomStudent[] };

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
  const requestKey = roomId && problemId ? `${roomId}:${problemId}` : '';
  const [data, setData] = useState<(DeliveryData & { key: string }) | null>(null);
  const { run, error } = useAsyncAction(loadDeliveryData);
  const requestId = useRef(0);

  const fetchData = useCallback(() => {
    if (!requestKey) return;
    const id = ++requestId.current;
    void run(roomId, problemId, withStudents).then((result) => {
      if (result.ok && id === requestId.current) setData({ key: requestKey, ...result.data });
    });
  }, [run, requestKey, roomId, problemId, withStudents]);

  useEffect(fetchData, [fetchData]);

  const refetch = useCallback(() => {
    setData(null);
    fetchData();
  }, [fetchData]);

  // Data loaded for another problem must not show up while the new one loads.
  const current = data?.key === requestKey ? data : null;
  return { data: current, setData, error: error?.message ?? null, refetch };
}

function useDeliverySubmit(
  roomId: string,
  problemId: string,
  onSaved: (delivery: ProblemDelivery) => void,
) {
  const { run, isLoading, error } = useAsyncAction(problemService.registerDelivery);
  const inFlight = useRef(false);

  const submit = useCallback(
    async (url: string): Promise<boolean> => {
      // A fast double tap would send the link twice before the button re-renders disabled.
      if (inFlight.current) return false;
      inFlight.current = true;
      const result = await run(roomId, problemId, url.trim());
      inFlight.current = false;
      if (result.ok) onSaved(result.data);
      return result.ok;
    },
    [run, roomId, problemId, onSaved],
  );

  return { submit, isSubmitting: isLoading, submitError: error?.message ?? null };
}

export function useProblemDeliveries(roomId: string, problemId: string, isProfessor: boolean) {
  const { data, setData, error, refetch } = useDeliveryData(roomId, problemId, isProfessor);
  const handleSaved = useCallback(
    (saved: ProblemDelivery) =>
      setData(
        (current) =>
          current && { ...current, deliveries: { minhaEntregaId: saved.id, entregas: [saved] } },
      ),
    [setData],
  );
  const { submit, isSubmitting, submitError } = useDeliverySubmit(roomId, problemId, handleSaved);
  const deliveries = data?.deliveries.entregas ?? [];

  return {
    isLoading: !data && !error,
    error,
    refetch,
    deliveries,
    students: data?.students ?? [],
    myDelivery: deliveries.find((item) => item.id === data?.deliveries.minhaEntregaId) ?? null,
    submit,
    isSubmitting,
    submitError,
  };
}
