import { useState } from 'react';
import { PlusIcon } from '@heroicons/react/24/outline';

export type TagRowItem = {
  id: string;
  nome: string;
  count: number;
  canIncrement: boolean;
};

const STEPPER_BTN =
  'relative flex size-7 items-center justify-center rounded-lg border border-brand-accent/20 bg-subtle text-xs font-bold text-brand-accent transition after:absolute after:-inset-2 hover:bg-brand-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-40';

function MarkTagButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="relative flex items-center gap-1 rounded-full border border-brand-accent bg-elevated px-3.5 py-1 text-xs font-bold text-brand-accent transition after:absolute after:inset-x-0 after:-inset-y-2 hover:bg-brand-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <PlusIcon className="size-3.5 stroke-[2.5]" />
      <span>Marcar</span>
    </button>
  );
}

function TagRowActions({
  tag,
  isPending,
  onIncrement,
  onDecrement,
}: {
  tag: TagRowItem;
  isPending: boolean;
  onIncrement: () => void;
  onDecrement: () => void;
}) {
  if (tag.count === 0) {
    return <MarkTagButton disabled={!tag.canIncrement || isPending} onClick={onIncrement} />;
  }
  return (
    <>
      <button
        type="button"
        aria-label={`Diminuir ${tag.nome}`}
        disabled={isPending}
        onClick={onDecrement}
        className={STEPPER_BTN}
      >
        −
      </button>
      <span className="rounded-full border border-border bg-brand-primary px-3 py-1 text-xs font-bold text-brand-on-primary shadow-xs tabular-nums">
        {tag.count === 1 ? '1 marcação' : `${tag.count} marcações`}
      </span>
      {tag.canIncrement && (
        <button
          type="button"
          aria-label={`Aumentar ${tag.nome}`}
          disabled={isPending}
          onClick={onIncrement}
          className={STEPPER_BTN}
        >
          +
        </button>
      )}
    </>
  );
}

export function TagRow({
  tag,
  isPending,
  onIncrement,
  onDecrement,
}: {
  tag: TagRowItem;
  isPending: boolean;
  onIncrement: () => void;
  onDecrement: () => void;
}) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-elevated p-3.5 shadow-xs">
      <span className="min-w-32 flex-1 text-sm font-semibold break-words text-brand-accent">
        {tag.nome}
      </span>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <TagRowActions
          tag={tag}
          isPending={isPending}
          onIncrement={onIncrement}
          onDecrement={onDecrement}
        />
      </div>
    </div>
  );
}

function CreateTagForm({
  nome,
  isCreating,
  onChange,
  onCancel,
  onSubmit,
}: {
  nome: string;
  isCreating: boolean;
  onChange: (value: string) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <form onSubmit={onSubmit} className="flex gap-2">
      <input
        type="text"
        placeholder="Nome da nova marcação"
        value={nome}
        maxLength={80}
        disabled={isCreating}
        onChange={(e) => onChange(e.target.value)}
        autoFocus
        className="h-10 min-w-0 flex-1 rounded-xl border border-brand-accent bg-elevated px-3 text-xs text-ink focus:outline-none disabled:opacity-50"
      />
      <button
        type="submit"
        disabled={isCreating || !nome.trim()}
        className="rounded-xl border border-brand-primary-border bg-brand-primary px-4 text-xs font-bold text-brand-on-primary hover:bg-brand-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
      >
        Salvar
      </button>
      <button
        type="button"
        disabled={isCreating}
        onClick={onCancel}
        className="px-2 text-xs font-semibold text-muted disabled:opacity-50"
      >
        Cancelar
      </button>
    </form>
  );
}

export function CreateTagSection({
  isCreating,
  onCreate,
}: {
  isCreating: boolean;
  onCreate: (nome: string) => Promise<boolean>;
}) {
  const [nome, setNome] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = nome.trim();
    if (!trimmed) return;
    if (await onCreate(trimmed)) {
      setNome('');
      setIsFormOpen(false);
    }
  }

  if (!isFormOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsFormOpen(true)}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand-accent/40 bg-brand-soft/50 py-3 text-xs font-bold text-brand-accent hover:bg-brand-soft"
      >
        <PlusIcon className="size-4" />
        <span>criar nova marcação</span>
      </button>
    );
  }

  return (
    <CreateTagForm
      nome={nome}
      isCreating={isCreating}
      onChange={setNome}
      onCancel={() => setIsFormOpen(false)}
      onSubmit={(e) => void handleSubmit(e)}
    />
  );
}
