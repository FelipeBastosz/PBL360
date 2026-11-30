import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/hooks/useToast';
import { toApiError } from '@/services/apiError';
import {
  memberRoomService,
  type ProblemHeading,
  type RoomHeading,
} from '@/services/memberRoom.service';
import { sessionService } from '@/services/session.service';
import type { ProblemTableReport, Session } from '@/types/session';
import { parseApiDate } from '@/utils/date';
import { parseBlobError, triggerBlobDownload } from '@/utils/download';

export type SessionTableReportsGroup = {
  session: Session;
  reports: ProblemTableReport[];
};

const dateSortKey = (value: string): number | null => {
  const parts = parseApiDate(value);
  if (!parts) return null;
  return parts.year * 10000 + parts.month * 100 + parts.day;
};

const compareSessions = (a: Session, b: Session): number => {
  const dateA = dateSortKey(a.data);
  const dateB = dateSortKey(b.data);
  if (dateA !== null && dateB !== null && dateA !== dateB) return dateA - dateB;
  return a.ordem - b.ordem;
};

function groupReportsBySession(
  sessions: Session[],
  reports: ProblemTableReport[],
): SessionTableReportsGroup[] {
  const reportsBySession = new Map<string, ProblemTableReport[]>();
  for (const report of reports) {
    const list = reportsBySession.get(report.sessao.id) ?? [];
    list.push(report);
    reportsBySession.set(report.sessao.id, list);
  }
  return [...sessions].sort(compareSessions).map((session) => ({
    session,
    reports: reportsBySession.get(session.id) ?? [],
  }));
}

async function loadProblemData(roomId: string, problemId: string, isProfessor: boolean) {
  const [room, problem, sessions, reports] = await Promise.all([
    memberRoomService.room(roomId, isProfessor),
    memberRoomService.problem(roomId, problemId, isProfessor),
    memberRoomService.sessions(roomId, problemId, isProfessor),
    sessionService.listProblemTableReports(roomId, problemId),
  ]);
  return { room, problem, groups: groupReportsBySession(sessions, reports) };
}

type TableReportsState = {
  key: string;
  room: RoomHeading | null;
  problem: ProblemHeading | null;
  groups: SessionTableReportsGroup[];
  error: string | null;
};

const INITIAL_STATE: TableReportsState = {
  key: '',
  room: null,
  problem: null,
  groups: [],
  error: null,
};

function useFocusRevalidation(enabled: boolean, onRevalidate: () => void) {
  useEffect(() => {
    if (!enabled) return;
    const handleFocus = () => onRevalidate();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') onRevalidate();
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled, onRevalidate]);
}

function useReportDownload() {
  const { notify } = useToast();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const downloadingRef = useRef<string | null>(null);

  const downloadReport = useCallback(
    async (report: ProblemTableReport) => {
      if (downloadingRef.current !== null) return;
      downloadingRef.current = report.id;
      setDownloadingId(report.id);
      try {
        const blob = await sessionService.downloadAttachment(report.sessao.id, report.id);
        triggerBlobDownload(blob, report.nomeArquivo);
      } catch (caught) {
        const message =
          (await parseBlobError(caught)) || 'Não foi possível baixar o relatório de mesa.';
        notify({ tone: 'error', message });
      } finally {
        downloadingRef.current = null;
        setDownloadingId(null);
      }
    },
    [notify],
  );

  return { downloadingId, downloadReport };
}

function useReportsLoader(roomId: string, problemId: string, isProfessor: boolean) {
  const requestKey = roomId && problemId ? `${roomId}:${problemId}:${isProfessor}` : '';
  const [state, setState] = useState<TableReportsState>(INITIAL_STATE);
  const requestIdRef = useRef(0);
  const inFlightRef = useRef(false);

  const fetchReports = useCallback(
    (silent: boolean) => {
      if (!requestKey || (silent && inFlightRef.current)) return;
      const requestId = ++requestIdRef.current;
      inFlightRef.current = true;
      loadProblemData(roomId, problemId, isProfessor)
        .then((data) => {
          if (requestId === requestIdRef.current)
            setState({ key: requestKey, ...data, error: null });
        })
        .catch((caught) => {
          if (requestId !== requestIdRef.current) return;
          const message = toApiError(caught).message;
          setState((prev) =>
            silent && prev.key === requestKey && !prev.error
              ? prev
              : { ...INITIAL_STATE, key: requestKey, error: message },
          );
        })
        .finally(() => {
          if (requestId === requestIdRef.current) inFlightRef.current = false;
        });
    },
    [roomId, problemId, isProfessor, requestKey],
  );

  useEffect(() => {
    fetchReports(false);
    return () => {
      requestIdRef.current += 1;
      inFlightRef.current = false;
    };
  }, [fetchReports]);

  return { requestKey, state, setState, fetchReports };
}

export function useProblemTableReports(roomId: string, problemId: string, isProfessor: boolean) {
  const { requestKey, state, setState, fetchReports } = useReportsLoader(
    roomId,
    problemId,
    isProfessor,
  );
  const { downloadingId, downloadReport } = useReportDownload();

  const refetch = useCallback(() => {
    if (!requestKey) return;
    setState(INITIAL_STATE);
    fetchReports(false);
  }, [requestKey, setState, fetchReports]);

  const revalidate = useCallback(() => fetchReports(true), [fetchReports]);
  useFocusRevalidation(Boolean(requestKey), revalidate);

  const isCurrent = Boolean(requestKey) && state.key === requestKey;

  return {
    room: isCurrent ? state.room : null,
    problem: isCurrent ? state.problem : null,
    groups: isCurrent ? state.groups : [],
    isLoading: Boolean(requestKey) && !isCurrent,
    error: isCurrent ? state.error : null,
    downloadingId,
    downloadReport,
    refetch,
  };
}
