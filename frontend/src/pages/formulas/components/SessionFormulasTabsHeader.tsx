import { useNavigate } from 'react-router-dom';
import { ChevronLeftIcon } from '@heroicons/react/24/outline';
import { UserMenuButton } from '@/components/layout/UserMenu';
import { useAuth } from '@/hooks/useAuth';
import { PAGE_CONTAINER_CLASS } from '@/components/ui/cardStyles';
import { cn } from '@/utils/cn';

export type FormulaActiveTab = 'DESEMPENHO' | 'NOTA_FINAL';

type Props = {
  activeTab: FormulaActiveTab;
  onTabChange: (tab: FormulaActiveTab) => void;
};

function FormulaTabs({ activeTab, onTabChange }: Props) {
  return (
    <div
      className={cn(
        PAGE_CONTAINER_CLASS,
        'flex items-center gap-6 overflow-x-auto text-sm font-semibold [-ms-overflow-style:none] [scrollbar-width:none] sm:gap-8 [&::-webkit-scrollbar]:hidden',
      )}
    >
      <button
        type="button"
        onClick={() => onTabChange('DESEMPENHO')}
        className={cn(
          'shrink-0 whitespace-nowrap pb-3 transition-colors border-b-2',
          activeTab === 'DESEMPENHO'
            ? 'border-brand-on-primary text-brand-on-primary'
            : 'border-transparent text-brand-on-primary/60 hover:text-brand-on-primary',
        )}
      >
        Fórmulas de Desempenho
      </button>
      <button
        type="button"
        onClick={() => onTabChange('NOTA_FINAL')}
        className={cn(
          'shrink-0 whitespace-nowrap pb-3 transition-colors border-b-2',
          activeTab === 'NOTA_FINAL'
            ? 'border-brand-on-primary text-brand-on-primary'
            : 'border-transparent text-brand-on-primary/60 hover:text-brand-on-primary',
        )}
      >
        Fórmula da Nota Final
      </button>
    </div>
  );
}

export function SessionFormulasTabsHeader({ activeTab, onTabChange }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="shrink-0 border-b border-brand-primary-border bg-brand-primary text-brand-on-primary shadow-md">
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
      <FormulaTabs activeTab={activeTab} onTabChange={onTabChange} />
    </header>
  );
}
