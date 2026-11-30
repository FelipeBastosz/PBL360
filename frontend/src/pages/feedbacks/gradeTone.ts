import type { ReceivedSessionComponents } from '@/types/feedback';

export type GradeTone = 'tutor' | 'self' | 'peer' | 'poker';

export const GRADE_TONE_CLASSES: Record<GradeTone, string> = {
  tutor: 'border-brand-border bg-brand-soft text-brand-accent',
  self: 'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-400/30 dark:bg-teal-500/15 dark:text-teal-300',
  peer: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-300',
  poker:
    'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-400/30 dark:bg-blue-500/15 dark:text-blue-300',
};

export type EvaluationType = {
  label: string;
  tone: Exclude<GradeTone, 'tutor'>;
  componentGrade: number | null;
};

export function resolveEvaluationType(avaliacoes: ReceivedSessionComponents): EvaluationType {
  if (avaliacoes.modalidade === 'AUTOAVALIACAO') {
    return {
      label: 'Autoavaliação',
      tone: 'self',
      componentGrade: avaliacoes.autoavaliacao?.nota ?? null,
    };
  }
  const isPoker = avaliacoes.pares?.origem === 'PLANNING_POKER';
  return {
    label: isPoker ? 'Planning Poker' : 'Avaliação entre pares',
    tone: isPoker ? 'poker' : 'peer',
    componentGrade: avaliacoes.pares?.nota ?? null,
  };
}
