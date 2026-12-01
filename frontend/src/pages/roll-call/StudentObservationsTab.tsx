import { useId, useState } from 'react';
import { ChevronDownIcon, ChevronRightIcon, ChevronUpIcon } from '@heroicons/react/24/outline';
import { Alert } from '@/components/ui/Alert';
import { Spinner } from '@/components/ui/Spinner';
import type {
  StudentObservationEntry,
  useStudentObservations,
} from '@/hooks/useStudentObservations';

type StudentObservationsState = ReturnType<typeof useStudentObservations>;

type StudentObservationsTabProps = {
  state: StudentObservationsState;
  onOpenMoreTags: () => void;
};

const STEPPER_BTN =
  'flex size-8 items-center justify-center rounded-lg border border-border bg-elevated text-sm font-bold text-brand-accent transition hover:bg-brand-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-brand-accent';

function ObservationEntryRow({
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
    <div className="flex w-full items-center justify-between gap-3 rounded-xl border border-border-subtle bg-elevated px-3.5 py-2.5 shadow-xs">
      <span className="min-w-0 flex-1 text-sm font-semibold break-words text-brand-accent">
        {entry.nome}
      </span>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          aria-label={`Diminuir marcação ${entry.nome}`}
          disabled={isPending}
          onClick={onDecrement}
          className={STEPPER_BTN}
        >
          −
        </button>
        <span className="flex size-7 items-center justify-center rounded-full border border-border bg-brand-primary text-xs font-bold text-brand-on-primary tabular-nums">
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

function ObservationsCardBody({ state }: { state: StudentObservationsState }) {
  if (state.isLoading) {
    return (
      <div role="status" className="flex items-center justify-center gap-2 py-4 text-xs text-muted">
        <Spinner className="size-5 text-brand-accent" />
        <span>Carregando marcações...</span>
      </div>
    );
  }
  if (state.loadError) {
    return (
      <div className="flex flex-col gap-2">
        <Alert tone="error">{state.loadError.message}</Alert>
        <button
          type="button"
          onClick={state.reload}
          className="self-start rounded-lg border border-border bg-elevated px-3 py-1.5 text-xs font-semibold text-brand-accent hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-brand-accent"
        >
          Tentar novamente
        </button>
      </div>
    );
  }
  if (state.recordedEntries.length === 0) {
    return (
      <p className="py-3 text-center text-xs text-muted">
        Nenhuma marcação registrada nesta sessão.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {state.recordedEntries.map((entry) => (
        <ObservationEntryRow
          key={entry.id}
          entry={entry}
          isPending={state.pendingTagId === entry.id}
          onIncrement={() => void state.incrementTag(entry.id)}
          onDecrement={() => void state.decrementTag(entry.id)}
        />
      ))}
    </div>
  );
}

export function StudentObservationsTab({ state, onOpenMoreTags }: StudentObservationsTabProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const panelId = useId();

  return (
    <div className="flex flex-col gap-3">
      {state.actionError && <Alert tone="error">{state.actionError.message}</Alert>}

      <section className="rounded-2xl border border-border-subtle bg-subtle/60 p-3.5">
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={panelId}
          onClick={() => setIsExpanded((open) => !open)}
          className="flex w-full items-center justify-between gap-2 text-left focus-visible:outline-2 focus-visible:outline-brand-accent"
        >
          <div>
            <h3 className="text-sm font-bold text-brand-accent">Observações rápidas</h3>
            <p className="mt-0.5 text-xs text-muted">
              Toque em + para somar uma marcação ao aluno.
            </p>
          </div>
          {isExpanded ? (
            <ChevronUpIcon className="size-5 shrink-0 text-brand-accent" aria-hidden />
          ) : (
            <ChevronDownIcon className="size-5 shrink-0 text-brand-accent" aria-hidden />
          )}
        </button>

        {isExpanded && (
          <div id={panelId} className="mt-3">
            <ObservationsCardBody state={state} />
          </div>
        )}
      </section>

      <button
        type="button"
        onClick={onOpenMoreTags}
        className="flex w-full items-center justify-between rounded-2xl border border-border-subtle bg-subtle/60 px-4 py-3.5 text-left text-sm font-bold text-brand-accent transition hover:bg-brand-soft active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-brand-accent"
      >
        <span>Outras marcações</span>
        <ChevronRightIcon className="size-5 shrink-0 text-brand-accent" aria-hidden />
      </button>
    </div>
  );
}
