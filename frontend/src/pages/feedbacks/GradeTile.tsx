import { formatGrade } from '@/utils/formatGrade';
import { cn } from '@/utils/cn';
import { GRADE_TONE_CLASSES, type GradeTone } from './gradeTone';

type GradeTileProps = {
  nota?: number | null;
  tone: GradeTone;
};

export function GradeTile({ nota, tone }: GradeTileProps) {
  if (typeof nota !== 'number' || !Number.isFinite(nota)) return null;

  return (
    <div
      data-testid="feedback-nota"
      className={cn(
        'flex min-w-[4.75rem] shrink-0 flex-col items-center rounded-xl border px-3 py-1.5',
        GRADE_TONE_CLASSES[tone],
      )}
    >
      <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Nota</span>{' '}
      <span className="text-xl font-extrabold leading-tight">{formatGrade(nota)}</span>
    </div>
  );
}
