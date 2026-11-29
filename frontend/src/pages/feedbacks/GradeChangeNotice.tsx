import { formatDate } from '@/utils/date';
import type { ReceivedGradeChange } from '@/types/feedback';

type GradeChangeNoticeProps = {
  alteracao?: ReceivedGradeChange | null;
};

// The API exposes only the most recent grade change of the session grade.
export function GradeChangeNotice({ alteracao }: GradeChangeNoticeProps) {
  if (!alteracao) return null;
  const reason = alteracao.justificativa?.trim();

  return (
    <section
      aria-label="Alteração da nota"
      className="flex flex-col gap-1 rounded-xl border border-brand-border bg-brand-soft/60 px-4 py-3"
    >
      <p className="text-xs font-semibold text-brand-accent">
        Nota alterada pelo professor em{' '}
        <time dateTime={alteracao.alteradaEm}>{formatDate(alteracao.alteradaEm)}</time>
      </p>
      {reason ? (
        <p className="whitespace-pre-line text-sm text-ink/90">
          <span className="font-medium">Justificativa:</span> {reason}
        </p>
      ) : (
        <p className="text-sm italic text-muted">
          O professor não registrou justificativa para esta alteração.
        </p>
      )}
    </section>
  );
}
