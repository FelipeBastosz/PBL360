import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlusIcon, ChevronLeftIcon } from '@heroicons/react/24/outline';
import { UserMenuButton } from '@/components/layout/UserMenu';
import { FAB_CONTAINER_CLASS, PAGE_CONTAINER_CLASS } from '@/components/ui/cardStyles';
import { useAuth } from '@/hooks/useAuth';
import { ROUTES } from '@/routes/paths';
import { cn } from '@/utils/cn';
import type { ApplyTarget } from '@/utils/navigationState';

export function PerformanceTablesHeader() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="shrink-0 border-b border-brand-primary-border bg-brand-primary text-brand-on-primary">
      <div className={cn(PAGE_CONTAINER_CLASS, 'flex h-16 items-center justify-between')}>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Voltar"
            className="-ml-1 rounded-full p-2 transition-transform hover:bg-brand-on-primary/10 active:scale-90"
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

export function PerformanceTablesFabMenu({
  onOpenCreateModal,
  target,
}: {
  onOpenCreateModal: () => void;
  target: ApplyTarget | null;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <div className={FAB_CONTAINER_CLASS}>
      {isOpen && (
        <div className="flex animate-fade-up flex-col items-end gap-2">
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              navigate(ROUTES.managePerformanceTables, { state: target });
            }}
            className="rounded-full border border-brand-accent bg-elevated px-5 py-2 text-sm font-semibold text-brand-accent shadow-sm hover:bg-brand-soft"
          >
            Editar uma fórmula
          </button>
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onOpenCreateModal();
            }}
            className="rounded-full border border-brand-accent bg-elevated px-5 py-2 text-sm font-semibold text-brand-accent shadow-sm hover:bg-brand-soft"
          >
            Criar nova fórmula
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'flex size-14 items-center justify-center rounded-full border border-brand-primary-border bg-brand-primary text-brand-on-primary shadow-lg transition-transform',
          isOpen ? 'rotate-45 bg-danger-solid' : '',
        )}
        aria-label="Ações de fórmula"
      >
        <PlusIcon className="size-6" strokeWidth={2.5} />
      </button>
    </div>
  );
}
