import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ChevronLeftIcon } from '@heroicons/react/24/outline';
import { UserMenuButton } from '@/components/layout/UserMenu';
import { Spinner } from '@/components/ui/Spinner';
import { Alert } from '@/components/ui/Alert';
import { SearchField } from '@/components/ui/SearchField';
import { useAuth } from '@/hooks/useAuth';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { performanceTableService } from '@/services/performance-table.service';
import { ROUTES } from '@/routes/paths';
import type { PerformanceTableSummary } from '@/types/performanceTable';
import { cn } from '@/utils/cn';
import { PAGE_CONTAINER_CLASS } from '@/components/ui/cardStyles';
import { readApplyTarget } from '@/utils/navigationState';

function ManageHeader() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="shrink-0 border-b border-brand-primary-border bg-brand-primary text-brand-on-primary">
      <div className={cn(PAGE_CONTAINER_CLASS, 'flex h-16 items-center justify-between')}>
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            aria-label="Voltar"
            className="-ml-1 rounded-full p-2 transition-[background-color,scale] duration-200 hover:bg-brand-on-primary/10 active:scale-90 focus-visible:outline-2 focus-visible:outline-brand-on-primary"
          >
            <ChevronLeftIcon className="size-6" strokeWidth={2} />
          </button>
          <h1 className="text-lg font-bold">Fórmulas</h1>
        </div>
        <UserMenuButton user={user} />
      </div>
    </header>
  );
}

function ManageSearch({ query, setQuery }: { query: string; setQuery: (q: string) => void }) {
  return (
    <div className={cn(PAGE_CONTAINER_CLASS, 'mt-4')}>
      <SearchField label="Pesquisar fórmula" value={query} onChange={setQuery} />
    </div>
  );
}

function FormulaSelectItem({
  table,
  isSelected,
  onSelect,
}: {
  table: PerformanceTableSummary;
  isSelected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'w-full rounded-[18px] border p-4 text-left font-bold transition-all shadow-sm',
        isSelected
          ? 'border-brand-accent bg-brand-soft text-brand-accent ring-2 ring-brand-accent'
          : 'border-border-subtle bg-elevated text-brand-accent hover:bg-subtle',
      )}
    >
      {table.nome}
    </button>
  );
}

function FormulaSelectList({
  tables,
  selectedId,
  onSelect,
}: {
  tables: PerformanceTableSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (tables.length === 0) {
    return <p className="mt-8 text-center text-sm text-muted">Nenhuma fórmula encontrada.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {tables.map((table) => (
        <FormulaSelectItem
          key={table.id}
          table={table}
          isSelected={selectedId === table.id}
          onSelect={() => onSelect(table.id)}
        />
      ))}
    </div>
  );
}

function ManageActions({
  onSubmit,
  onCancel,
  hasSelection,
}: {
  onSubmit: () => void;
  onCancel: () => void;
  hasSelection: boolean;
}) {
  return (
    <div className="mt-12 flex flex-col gap-3 pb-8">
      <p className="text-center text-sm text-brand-300">Toque na fórmula que deseja editar.</p>
      <button
        type="button"
        onClick={onSubmit}
        disabled={!hasSelection}
        className={cn(
          'w-full rounded-[14px] border border-brand-primary-border bg-brand-primary py-3.5 text-base font-bold text-brand-on-primary shadow-lg transition-transform active:scale-[0.98]',
          !hasSelection ? 'opacity-60 cursor-not-allowed' : 'hover:bg-brand-primary-hover',
        )}
      >
        Selecionar fórmula
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="relative text-center text-sm font-semibold text-brand-accent underline after:absolute after:inset-x-0 after:-inset-y-2 hover:opacity-80"
      >
        Cancelar
      </button>
    </div>
  );
}

export function ManagePerformanceTablesPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const target = readApplyTarget(location.state);
  const roomId = target?.roomId;
  const [tables, setTables] = useState<PerformanceTableSummary[]>([]);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const fetchTables = useCallback(async (): Promise<PerformanceTableSummary[]> => {
    return roomId ? performanceTableService.listByRoom(roomId) : performanceTableService.list();
  }, [roomId]);

  const { run, isLoading, error } = useAsyncAction(fetchTables);

  useEffect(() => {
    run().then((result) => {
      if (result.ok) setTables(result.data);
    });
  }, [run]);

  const filtered = tables.filter((t) => t.nome.toLowerCase().includes(query.toLowerCase()));

  function handleComplete() {
    if (selectedId) {
      navigate(`${ROUTES.performanceTables}/${selectedId}/editar`, { state: target });
    }
  }

  return (
    <div className="min-h-dvh bg-surface">
      <ManageHeader />
      <ManageSearch query={query} setQuery={setQuery} />

      <main className={cn(PAGE_CONTAINER_CLASS, 'mt-6 flex flex-col')}>
        {isLoading && (
          <div className="mt-12 flex justify-center">
            <Spinner className="size-8 text-brand-accent" />
          </div>
        )}
        {error && <Alert tone="error">{error.message}</Alert>}

        {!isLoading && (
          <>
            <FormulaSelectList tables={filtered} selectedId={selectedId} onSelect={setSelectedId} />
            <ManageActions
              onSubmit={handleComplete}
              onCancel={() => navigate(-1)}
              hasSelection={Boolean(selectedId)}
            />
          </>
        )}
      </main>
    </div>
  );
}

export default ManagePerformanceTablesPage;
