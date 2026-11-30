import { useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { PAGE_CONTAINER_CLASS } from '@/components/ui/cardStyles';
import { Spinner } from '@/components/ui/Spinner';
import { useStudentObservations } from '@/hooks/useStudentObservations';
import { cn } from '@/utils/cn';
import { EvaluationHeader } from './components/EvaluationHeader';
import { CreateTagSection, TagRow, type TagRowItem } from './components/ObservationTagRows';

function buildRowItems(
  tags: ReturnType<typeof useStudentObservations>['tags'],
  counts: Record<string, number>,
  recordedEntries: ReturnType<typeof useStudentObservations>['recordedEntries'],
): TagRowItem[] {
  const catalogIds = new Set(tags.map((t) => t.id));
  const catalogRows: TagRowItem[] = tags.map((tag) => ({
    id: tag.id,
    nome: tag.nome,
    count: counts[tag.id] ?? 0,
    canIncrement: true,
  }));
  const extraRows: TagRowItem[] = recordedEntries
    .filter((entry) => !catalogIds.has(entry.id))
    .map((entry) => ({
      id: entry.id,
      nome: entry.nome,
      count: entry.count,
      canIncrement: false,
    }));
  return [...catalogRows, ...extraRows].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

function TagsPageContent({
  studentName,
  items,
  obs,
  onCreateTag,
  onDone,
}: {
  studentName: string;
  items: TagRowItem[];
  obs: ReturnType<typeof useStudentObservations>;
  onCreateTag: (nome: string) => Promise<boolean>;
  onDone: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-base font-bold break-words text-brand-accent">
        Todas as marcações: {studentName}
      </h2>
      <CreateTagSection isCreating={obs.isCreatingTag} onCreate={onCreateTag} />
      <div className="flex flex-col gap-2">
        {items.map((tag) => (
          <TagRow
            key={tag.id}
            tag={tag}
            isPending={obs.pendingTagId === tag.id}
            onIncrement={() => void obs.incrementTag(tag.id)}
            onDecrement={() => void obs.decrementTag(tag.id)}
          />
        ))}
      </div>
      <button
        type="button"
        onClick={onDone}
        className="mt-4 w-full rounded-2xl border border-brand-primary-border bg-brand-primary py-3.5 text-base font-bold text-brand-on-primary shadow-lg hover:bg-brand-primary-hover"
      >
        Concluir
      </button>
    </div>
  );
}

export function StudentObservationTagsPage() {
  const { sessionId = '', studentId = '' } = useParams<{ sessionId: string; studentId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const studentName = (location.state as { studentName?: string })?.studentName || 'Aluno';
  const obs = useStudentObservations(sessionId, studentId);
  const items = useMemo(
    () => buildRowItems(obs.tags, obs.counts, obs.recordedEntries),
    [obs.tags, obs.counts, obs.recordedEntries],
  );

  return (
    <div className="min-h-dvh bg-surface pb-12">
      <EvaluationHeader onBack={() => navigate(-1)} />
      <main className={cn(PAGE_CONTAINER_CLASS, 'mt-4 flex flex-col gap-4')}>
        {obs.loadError && (
          <Alert tone="error">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{obs.loadError.message}</span>
              <button
                type="button"
                onClick={obs.reload}
                className="rounded-lg border border-danger/30 bg-elevated px-2.5 py-1 text-xs font-semibold text-danger hover:bg-danger-soft"
              >
                Tentar novamente
              </button>
            </div>
          </Alert>
        )}
        {obs.actionError && <Alert tone="error">{obs.actionError.message}</Alert>}
        {obs.isLoading && (
          <div className="mt-12 flex justify-center">
            <Spinner className="size-8 text-brand-accent" />
          </div>
        )}
        {!obs.isLoading && !obs.loadError && (
          <TagsPageContent
            studentName={studentName}
            items={items}
            obs={obs}
            onCreateTag={async (nome) => (await obs.createAndMarkTag(nome)).ok}
            onDone={() => navigate(-1)}
          />
        )}
      </main>
    </div>
  );
}

export default StudentObservationTagsPage;
