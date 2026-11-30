import { Spinner } from '@/components/ui/Spinner';
import type { SessionReleasesResponse } from '@/types/session';
import { SessionActionGrid } from './SessionActionGrid';
import { SessionEvaluationsCard } from './SessionEvaluationsCard';
import { SessionAttachments } from './SessionAttachments';
import { PlanningPokerHubCard } from './PlanningPokerHubCard';
import { usePlanningPokerEntry } from './usePlanningPokerEntry';
import { StudentEvaluationCenter } from './StudentEvaluationCenter';
import { StudentPokerNotice } from './StudentPokerNotice';
import { SessionGeneralEvaluationCard } from './components/SessionGeneralEvaluationCard';

type SessionHubContentProps = {
  isLoading: boolean;
  isProfessor: boolean;
  basePath: string;
  sessionId: string;
  releases: SessionReleasesResponse | null;
  onToggle: (type: 'autoavaliacao' | 'pares') => void;
  isAttendancePending: boolean;
  isUpdating: boolean;
};

type StudentHubContentProps = { sessionId: string; basePath: string; pokerPath: string };

function StudentHubContent({ sessionId, basePath, pokerPath }: StudentHubContentProps) {
  return (
    <>
      <StudentEvaluationCenter feedbackHref={`${basePath}/feedback`} className="lg:col-span-2">
        <StudentPokerNotice sessionId={sessionId} pokerPath={pokerPath} />
      </StudentEvaluationCenter>
      <SessionAttachments sessionId={sessionId} canUpload className="lg:col-span-2" />
    </>
  );
}

type ProfessorHubContentProps = {
  sessionId: string;
  basePath: string;
  pokerPath: string;
  releases: SessionReleasesResponse | null;
  onToggle: (type: 'autoavaliacao' | 'pares') => void;
  isAttendancePending: boolean;
  isUpdating: boolean;
};

function ProfessorHubContent(props: ProfessorHubContentProps) {
  const pokerEntry = usePlanningPokerEntry(props.sessionId, props.pokerPath, props.releases);
  const isStudentEvalActive = Boolean(
    props.releases?.autoavaliacao.liberada || props.releases?.pares.liberada,
  );
  const isPokerActive = Boolean(pokerEntry.availability?.pokerAbertoId);

  return (
    <>
      <div className="grid gap-4 lg:col-span-2 lg:grid-cols-12 lg:items-stretch [&>*]:min-w-0">
        <SessionActionGrid
          basePath={props.basePath}
          isStudentEvalActive={isStudentEvalActive}
          isPokerActive={isPokerActive}
          className="lg:col-span-8"
        >
          <PlanningPokerHubCard
            sessionId={props.sessionId}
            pokerPath={props.pokerPath}
            refreshKey={props.releases}
            entry={pokerEntry}
          />
        </SessionActionGrid>
        <SessionEvaluationsCard
          releases={props.releases}
          onToggle={props.onToggle}
          isAttendancePending={props.isAttendancePending}
          isLoading={props.isUpdating}
          className="h-full lg:col-span-4"
        />
      </div>
      <SessionAttachments sessionId={props.sessionId} canUpload className="lg:col-span-2" />
      <SessionGeneralEvaluationCard
        sessionId={props.sessionId}
        isProfessor={true}
        className="lg:col-span-2"
      />
    </>
  );
}

export function SessionHubContent(props: SessionHubContentProps) {
  if (props.isLoading) {
    return (
      <div className="mt-10 flex justify-center lg:col-span-2">
        <Spinner className="size-8 text-brand-accent" />
      </div>
    );
  }

  const pokerPath = `${props.basePath}/planning-poker`;

  if (!props.isProfessor) {
    return (
      <StudentHubContent
        sessionId={props.sessionId}
        basePath={props.basePath}
        pokerPath={pokerPath}
      />
    );
  }

  return (
    <ProfessorHubContent
      sessionId={props.sessionId}
      basePath={props.basePath}
      pokerPath={pokerPath}
      releases={props.releases}
      onToggle={props.onToggle}
      isAttendancePending={props.isAttendancePending}
      isUpdating={props.isUpdating}
    />
  );
}
