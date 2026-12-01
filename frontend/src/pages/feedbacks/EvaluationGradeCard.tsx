import type { ReactNode } from 'react';
import { PencilSquareIcon, RectangleStackIcon, UserGroupIcon } from '@heroicons/react/24/outline';
import type { ReceivedFeedbackResponse, ReceivedSessionComponents } from '@/types/feedback';
import { formatDate } from '@/utils/date';
import { cn } from '@/utils/cn';
import { FeedbackBadge } from './FeedbackBadge';
import { GradeTile } from './GradeTile';
import { GRADE_TONE_CLASSES, resolveEvaluationType, type GradeTone } from './gradeTone';

const TONE_ICONS: Record<Exclude<GradeTone, 'tutor'>, typeof PencilSquareIcon> = {
  self: PencilSquareIcon,
  peer: UserGroupIcon,
  poker: RectangleStackIcon,
};

type EvaluationGradeCardProps = {
  avaliacoes: ReceivedSessionComponents;
  nota?: number | null;
  subtitle?: string;
  feedback?: ReceivedFeedbackResponse | null;
  children?: ReactNode;
};

// Card for sessions graded by self or peer assessment: the evaluation type replaces the author.
export function EvaluationGradeCard({
  avaliacoes,
  nota,
  subtitle,
  feedback,
  children,
}: EvaluationGradeCardProps) {
  const { label, tone, componentGrade } = resolveEvaluationType(avaliacoes);
  const Icon = TONE_ICONS[tone];
  const text = feedback?.texto?.trim();

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-elevated p-5 shadow-sm">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl border',
              GRADE_TONE_CLASSES[tone],
            )}
          >
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold text-ink">{label}</span>
            {subtitle && <span className="text-xs text-muted">{subtitle}</span>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <FeedbackBadge isNew={feedback?.novo} />
          <GradeTile nota={nota ?? componentGrade} tone={tone} />
        </div>
      </header>

      {children}

      {text && feedback && (
        <>
          <p className="whitespace-pre-line text-sm leading-relaxed text-ink/90">{text}</p>
          <footer className="text-right text-[11px] text-muted/80">
            Comentário de {feedback.autor.nome} ·{' '}
            {formatDate(feedback.editadoEm ?? feedback.criadoEm)}
          </footer>
        </>
      )}
    </article>
  );
}
