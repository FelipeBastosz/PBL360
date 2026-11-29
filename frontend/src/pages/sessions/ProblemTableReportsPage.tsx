import { useNavigate, useParams } from 'react-router-dom';
import { BackHeader } from '@/components/layout/BackHeader';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { PAGE_CONTAINER_CLASS } from '@/components/ui/cardStyles';
import { Spinner } from '@/components/ui/Spinner';
import { useAuth } from '@/hooks/useAuth';
import type { ProblemTableReport } from '@/types/session';
import { cn } from '@/utils/cn';
import { SessionTableReportsSection } from './components/SessionTableReportsSection';
import { useProblemTableReports, type SessionTableReportsGroup } from './useProblemTableReports';

type ContentProps = {
  isLoading: boolean;
  error: string | null;
  groups: SessionTableReportsGroup[];
  roomId: string;
  problemId: string;
  downloadingId: string | null;
  onDownload: (report: ProblemTableReport) => void;
  onRetry: () => void;
};

function TableReportsError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <Alert tone="error">{error}</Alert>
      <Button
        type="button"
        variant="outline"
        onClick={onRetry}
        className="self-start !h-9 !w-auto px-4 text-sm"
      >
        Tentar novamente
      </Button>
    </div>
  );
}

function TableReportsContent({
  isLoading,
  error,
  groups,
  roomId,
  problemId,
  downloadingId,
  onDownload,
  onRetry,
}: ContentProps) {
  if (isLoading) {
    return (
      <div className="mt-10 flex justify-center">
        <Spinner className="size-8 text-brand-accent" label="Carregando relatórios de mesa" />
      </div>
    );
  }
  if (error) return <TableReportsError error={error} onRetry={onRetry} />;
  if (groups.length === 0) {
    return (
      <p className="mt-10 text-center text-sm text-muted">
        Nenhuma sessão cadastrada neste problema.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <SessionTableReportsSection
          key={group.session.id}
          group={group}
          sessionPath={`/turmas/${roomId}/problemas/${problemId}/sessoes/${group.session.id}`}
          downloadingId={downloadingId}
          onDownload={onDownload}
        />
      ))}
    </div>
  );
}

export default function ProblemTableReportsPage() {
  const { roomId = '', problemId = '' } = useParams<{ roomId: string; problemId: string }>();
  const navigate = useNavigate();
  const isProfessor = useAuth().user?.tipo === 'PROFESSOR';
  const { room, problem, groups, isLoading, error, downloadingId, downloadReport, refetch } =
    useProblemTableReports(roomId, problemId, isProfessor);

  const subtitle = [problem?.titulo || 'Problema', room?.nome].filter(Boolean).join(' · ');

  return (
    <div className="min-h-dvh bg-surface pb-12">
      <BackHeader
        title="Relatórios de Mesa"
        subtitle={subtitle}
        onBack={() => navigate(`/turmas/${roomId}/problemas/${problemId}`)}
      />
      <main className={cn(PAGE_CONTAINER_CLASS, 'mt-6 flex flex-col gap-4')}>
        <TableReportsContent
          isLoading={isLoading}
          error={error}
          groups={groups}
          roomId={roomId}
          problemId={problemId}
          downloadingId={downloadingId}
          onDownload={(report) => void downloadReport(report)}
          onRetry={refetch}
        />
      </main>
    </div>
  );
}
