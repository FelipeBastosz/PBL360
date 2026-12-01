import { useId, useState } from 'react';
import { ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/24/outline';
import { Alert } from '@/components/ui/Alert';
import { Spinner } from '@/components/ui/Spinner';
import {
  useStudentObservations,
  type StudentObservationEntry,
} from '@/hooks/useStudentObservations';
import { cn } from '@/utils/cn';

type StudentObservationsState = ReturnType<typeof useStudentObservations>;

type StudentObservationsAccordionProps = {
  sessionId?: string | null;
  studentId?: string | null;
  observations?: StudentObservationsState;
  defaultExpanded?: boolean;
  title?: string;
};

function HeaderCounter({
  isLoading,
  hasError,
  totalCount,
}: {
  isLoading: boolean;
  hasError: boolean;
  totalCount: number;
}) {
  if (isLoading) {
    return (
      <span className="inline-flex items-center">
        <Spinner className="size-4 text-brand-accent" />
        <span className="sr-only">Carregando marcações...</span>
      </span>
    );
  }
  if (hasError) return null;
  return (
    <span
      aria-label={totalCount === 1 ? '1 marcação' : `${totalCount} marcações`}
      className={cn(
        'flex h-5 min-w-5 items-center justify-center rounded-full border px-1.5 text-[11px] font-bold tabular-nums',
        totalCount > 0
          ? 'border-border bg-brand-primary text-brand-on-primary'
          : 'border-border bg-elevated text-muted',
      )}
    >
      {totalCount}
    </span>
  );
}

function AccordionBody({
  isLoading,
  entries,
}: {
  isLoading: boolean;
  entries: StudentObservationEntry[];
}) {
  if (isLoading) {
    return (
      <div role="status" className="flex items-center justify-center gap-2 py-2 text-xs text-muted">
        <Spinner className="size-4 text-brand-accent" />
        <span>Carregando marcações...</span>
      </div>
    );
  }
  if (entries.length === 0) {
    return <p className="py-1 text-xs text-muted">Nenhuma marcação registrada nesta sessão.</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-elevated px-3.5 py-2"
        >
          <span className="min-w-0 flex-1 text-xs font-semibold break-words text-brand-accent">
            {entry.nome}
          </span>
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border bg-brand-primary text-xs font-bold text-brand-on-primary tabular-nums">
            {entry.count}
          </span>
        </li>
      ))}
    </ul>
  );
}

function AccordionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Alert tone="error">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>{message}</span>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border border-danger/30 bg-elevated px-2.5 py-1 text-xs font-semibold text-danger hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-danger"
        >
          Tentar novamente
        </button>
      </div>
    </Alert>
  );
}

function StudentObservationsAccordionView({
  obs,
  defaultExpanded,
  title,
}: {
  obs: StudentObservationsState;
  defaultExpanded: boolean;
  title: string;
}) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const panelId = useId();
  const Chevron = isExpanded ? ChevronUpIcon : ChevronDownIcon;

  return (
    <section
      aria-label={title}
      className="flex flex-col gap-2.5 rounded-2xl border border-border-subtle bg-subtle p-3.5"
    >
      <button
        type="button"
        aria-expanded={isExpanded}
        aria-controls={panelId}
        onClick={() => setIsExpanded((open) => !open)}
        className="flex w-full items-center justify-between gap-2 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-brand-accent"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</span>
          <HeaderCounter
            isLoading={obs.isLoading}
            hasError={Boolean(obs.loadError)}
            totalCount={obs.totalCount}
          />
        </span>
        <Chevron className="size-4 shrink-0 text-muted" aria-hidden />
      </button>

      {obs.loadError && <AccordionError message={obs.loadError.message} onRetry={obs.reload} />}

      {isExpanded && !obs.loadError && (
        <div id={panelId}>
          <AccordionBody isLoading={obs.isLoading} entries={obs.recordedEntries} />
        </div>
      )}
    </section>
  );
}

export function StudentObservationsAccordion({
  sessionId,
  studentId,
  observations,
  defaultExpanded = false,
  title = 'Observações da sessão',
}: StudentObservationsAccordionProps) {
  const fetched = useStudentObservations(sessionId, studentId, {
    includeCatalog: false,
    enabled: !observations,
  });

  if (!observations && (!sessionId || !studentId)) return null;

  return (
    <StudentObservationsAccordionView
      obs={observations ?? fetched}
      defaultExpanded={defaultExpanded}
      title={title}
    />
  );
}
