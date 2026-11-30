import type { ComponentType, ReactNode, SVGProps } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AdjustmentsHorizontalIcon,
  ChatBubbleBottomCenterTextIcon,
  ClipboardDocumentListIcon,
  DocumentTextIcon,
} from '@heroicons/react/24/outline';
import { ROUTES } from '@/routes/paths';
import { INTERACTIVE_CARD_CLASS } from '@/components/ui/cardStyles';
import type { GeneralFeedbackResponse } from '@/types/feedback';
import { cn } from '@/utils/cn';

const ACTION_CLASS = cn(INTERACTIVE_CARD_CLASS, 'flex-row items-center gap-4 p-4 text-left');

type ActionCardProps = {
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  description: ReactNode;
  onClick?: () => void;
};

function ActionCard({ Icon, title, description, onClick }: ActionCardProps) {
  return (
    <button type="button" onClick={onClick} className={ACTION_CLASS}>
      <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-accent transition-transform duration-200 group-hover:scale-105">
        <Icon className="size-6" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="text-base font-bold text-ink">{title}</h3>
        <p className="mt-1 text-xs text-muted">{description}</p>
      </div>
    </button>
  );
}

function resolveFeedbackDescription(
  generalFeedback: GeneralFeedbackResponse | null | undefined,
  isLoading: boolean,
): ReactNode {
  if (isLoading) return 'Carregando feedback...';
  if (generalFeedback?.texto) return 'Feedback registrado';
  return 'Parecer geral da turma';
}

type ProblemTopActionsProps = {
  isProfessor: boolean;
  roomId: string;
  problemId: string;
  generalFeedback?: GeneralFeedbackResponse | null;
  isGeneralFeedbackLoading?: boolean;
  onOpenGeneralFeedback?: () => void;
};

type ProfessorActionsProps = Omit<ProblemTopActionsProps, 'isProfessor'> & {
  onNavigate: (path: string) => void;
};

const fillParams = (template: string, roomId: string, problemId: string) =>
  template.replace(':roomId', roomId).replace(':problemId', problemId);

function ProfessorActions({
  roomId,
  problemId,
  generalFeedback,
  isGeneralFeedbackLoading = false,
  onOpenGeneralFeedback,
  onNavigate,
}: ProfessorActionsProps) {
  const gradesPath = fillParams(ROUTES.problemGrades, roomId, problemId);
  const formulaPath = fillParams(ROUTES.problemFormula, roomId, problemId);

  return (
    <>
      <ActionCard
        Icon={DocumentTextIcon}
        title="Relatório Final"
        description="Nota final do problema"
        onClick={() => onNavigate(gradesPath)}
      />
      <ActionCard
        Icon={AdjustmentsHorizontalIcon}
        title="Fórmulas"
        description="Pesos da nota final"
        onClick={() => onNavigate(formulaPath)}
      />
      <ActionCard
        Icon={ChatBubbleBottomCenterTextIcon}
        title="Feedback Geral"
        description={resolveFeedbackDescription(generalFeedback, isGeneralFeedbackLoading)}
        onClick={onOpenGeneralFeedback}
      />
    </>
  );
}

export function ProblemTopActions({
  isProfessor,
  roomId,
  problemId,
  generalFeedback,
  isGeneralFeedbackLoading = false,
  onOpenGeneralFeedback,
}: ProblemTopActionsProps) {
  const navigate = useNavigate();
  const feedbacksPath = fillParams(ROUTES.problemFeedbacks, roomId, problemId);
  const tableReportsPath = fillParams(ROUTES.problemTableReports, roomId, problemId);

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {isProfessor ? (
        <ProfessorActions
          roomId={roomId}
          problemId={problemId}
          generalFeedback={generalFeedback}
          isGeneralFeedbackLoading={isGeneralFeedbackLoading}
          onOpenGeneralFeedback={onOpenGeneralFeedback}
          onNavigate={(path) => navigate(path)}
        />
      ) : (
        <ActionCard
          Icon={ChatBubbleBottomCenterTextIcon}
          title="Notas e Feedbacks"
          description="Parecer geral e notas das sessões"
          onClick={() => navigate(feedbacksPath)}
        />
      )}

      <ActionCard
        Icon={ClipboardDocumentListIcon}
        title="Relatórios de Mesa"
        description="Relatórios das sessões"
        onClick={() => navigate(tableReportsPath)}
      />
    </div>
  );
}
