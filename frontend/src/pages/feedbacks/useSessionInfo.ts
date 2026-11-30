import { useEffect, useState } from 'react';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { sessionService } from '@/services/session.service';
import type { MemberSession } from '@/types/session';

// Session title and date for the card header; a failure only hides that line.
export function useSessionInfo(sessionId?: string) {
  const [session, setSession] = useState<Pick<MemberSession, 'titulo' | 'data'> | null>(null);
  const { run } = useAsyncAction(sessionService.getForMember);

  useEffect(() => {
    if (!sessionId) return;
    run(sessionId).then((res) => {
      if (res.ok && res.data) setSession({ titulo: res.data.titulo, data: res.data.data });
    });
  }, [sessionId, run]);

  return session;
}
