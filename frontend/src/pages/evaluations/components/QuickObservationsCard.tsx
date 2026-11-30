import { Alert } from '@/components/ui/Alert';
import { Spinner } from '@/components/ui/Spinner';
import type {
  StudentObservationEntry,
  useStudentObservations,
} from '@/hooks/useStudentObservations';

type ObservationsState = ReturnType<typeof useStudentObservations>;

type Props = {
  observations: ObservationsState;
  onNavigateMoreTags: () => void;
};

const STEPPER_BTN =
  'relative flex size-6 items-center justify-center rounded-lg border border-brand-accent/20 bg-elevated text-xs font-bold text-brand-accent after:absolute after:-inset-2 hover:bg-brand-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-40';

function ActiveTagRow({
  entry,
  isPending,
  onIncrement,
  onDecrement,
}: {
  entry: StudentObservationEntry;
  isPending: boolean;
  onIncrement: () => void;
  onDecrement: () => void;
}) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-accent/15 bg-brand-soft/60 p-3 shadow-xs">
      <span className="min-w-32 flex-1 text-xs font-semibold break-words text-brand-accent">
        {entry.nome}
      </span>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <button
          type="button"
          aria-label={`Diminuir marcação ${entry.nome}`}
          disabled={isPending}
          onClick={onDecrement}
          className={STEPPER_BTN}
        >
          −
        </button>
        <span className="flex size-5 items-center justify-center rounded-full border border-brand-primary-border bg-brand-primary text-[11px] font-bold text-brand-on-primary tabular-nums">
          {entry.count}
        </span>
        <button
          type="button"
          aria-label={`Aumentar marcação ${entry.nome}`}
          disabled={!entry.canIncrement || isPending}
          title={!entry.canIncrement ? 'Marcação indisponível para nova adição' : undefined}
          onClick={onIncrement}
          className={STEPPER_BTN}
        >
          +
        </button>
      </div>
    </div>
  );
}

function QuickObservationsBody({ observations }: { observations: ObservationsState }) {
  if (observations.isLoading) {
    return (
      <div role="status" className="flex items-center justify-center gap-2 py-3 text-xs text-muted">
        <Spinner className="size-5 text-brand-accent" />
        <span>Carregando marcações...</span>
      </div>
    );
  }
  if (observations.loadError) {
    return (
      <div className="flex flex-col gap-2">
        <Alert tone="error">{observations.loadError.message}</Alert>
        <button
          type="button"
          onClick={observations.reload}
          className="self-start rounded-lg border border-border bg-elevated px-3 py-1.5 text-xs font-semibold text-brand-accent hover:bg-brand-soft"
        >
          Tentar novamente
        </button>
      </div>
    );
  }
  if (observations.recordedEntries.length === 0) {
    return <p className="py-2 text-center text-xs text-muted">Nenhuma marcação atribuída ainda.</p>;
  }
  return (
    <>
      {observations.recordedEntries.map((entry) => (
        <ActiveTagRow
          key={entry.id}
          entry={entry}
          isPending={observations.pendingTagId === entry.id}
          onIncrement={() => void observations.incrementTag(entry.id)}
          onDecrement={() => void observations.decrementTag(entry.id)}
        />
      ))}
    </>
  );
}

export function QuickObservationsCard({ observations, onNavigateMoreTags }: Props) {
  return (
    <div className="rounded-2xl border border-border-subtle bg-elevated p-5 shadow-sm">
      <h2 className="text-base font-bold text-brand-accent">Observações rápidas</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Marcações registradas para o aluno nesta sessão.
      </p>

      {observations.actionError && (
        <Alert tone="error" className="mt-3">
          {observations.actionError.message}
        </Alert>
      )}

      <div className="mt-4 flex flex-col gap-2.5">
        <QuickObservationsBody observations={observations} />
      </div>

      <button
        type="button"
        onClick={onNavigateMoreTags}
        className="mt-4 block w-full rounded-xl border border-brand-accent bg-elevated py-2.5 text-center text-xs font-bold text-brand-accent transition hover:bg-brand-soft"
      >
        Ver outras marcações
      </button>
    </div>
  );
}
