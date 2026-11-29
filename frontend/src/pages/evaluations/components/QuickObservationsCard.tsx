import type { BehaviorTag } from '@/types/observation';

type Props = {
  tags: BehaviorTag[];
  counts: Record<string, number>;
  onIncrement: (tagId: string) => void;
  onDecrement: (tagId: string) => void;
  onNavigateMoreTags: () => void;
};

function ActiveTagRow({
  tag,
  count,
  onIncrement,
  onDecrement,
}: {
  tag: BehaviorTag;
  count: number;
  onIncrement: () => void;
  onDecrement: () => void;
}) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-accent/15 bg-brand-soft/60 p-3 shadow-xs">
      <span className="min-w-32 flex-1 text-xs font-semibold break-words text-brand-accent">
        {tag.nome}
      </span>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <button
          type="button"
          aria-label={`Diminuir marcação ${tag.nome}`}
          onClick={onDecrement}
          className="relative flex size-6 items-center justify-center rounded-lg border border-brand-accent/20 bg-elevated text-xs font-bold text-brand-accent after:absolute after:-inset-2 hover:bg-brand-soft active:scale-95"
        >
          −
        </button>
        <span className="flex size-5 items-center justify-center rounded-full border border-brand-primary-border bg-brand-primary text-[11px] font-bold text-brand-on-primary">
          {count}
        </span>
        <button
          type="button"
          aria-label={`Aumentar marcação ${tag.nome}`}
          onClick={onIncrement}
          className="relative flex size-6 items-center justify-center rounded-lg border border-brand-accent/20 bg-elevated text-xs font-bold text-brand-accent after:absolute after:-inset-2 hover:bg-brand-soft active:scale-95"
        >
          +
        </button>
      </div>
    </div>
  );
}

export function QuickObservationsCard({
  tags,
  counts,
  onIncrement,
  onDecrement,
  onNavigateMoreTags,
}: Props) {
  const activeTags = tags.filter((t) => (counts[t.id] ?? 0) > 0);

  return (
    <div className="rounded-2xl border border-border-subtle bg-elevated p-5 shadow-sm">
      <h2 className="text-base font-bold text-brand-accent">Observações rápidas</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Marcações registradas para o aluno nesta sessão.
      </p>

      <div className="mt-4 flex flex-col gap-2.5">
        {activeTags.length === 0 ? (
          <p className="py-2 text-center text-xs text-muted">Nenhuma marcação atribuída ainda.</p>
        ) : (
          activeTags.map((tag) => (
            <ActiveTagRow
              key={tag.id}
              tag={tag}
              count={counts[tag.id] ?? 0}
              onIncrement={() => onIncrement(tag.id)}
              onDecrement={() => onDecrement(tag.id)}
            />
          ))
        )}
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
