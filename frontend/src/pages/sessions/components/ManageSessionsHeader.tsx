import { Link } from 'react-router-dom';
import { ChevronLeftIcon } from '@heroicons/react/24/outline';
import { UserMenuButton } from '@/components/layout/UserMenu';
import type { UserResponse } from '@/types/auth';
import type { Problem } from '@/types/problem';
import { PAGE_CONTAINER_CLASS } from '@/components/ui/cardStyles';
import { cn } from '@/utils/cn';

type HeaderProps = {
  problem: Problem | null;
  userNome?: string;
  user?: Pick<UserResponse, 'id' | 'nome' | 'possuiFoto'> | null;
  backUrl: string;
};

export function ManageSessionsHeader({ problem, userNome, user, backUrl }: HeaderProps) {
  return (
    <header className="shrink-0 border-b border-brand-primary-border bg-brand-primary text-brand-on-primary">
      <div className={cn(PAGE_CONTAINER_CLASS, 'flex h-16 items-center justify-between gap-3')}>
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to={backUrl}
            aria-label="Voltar para as sessões"
            className="-ml-1 shrink-0 rounded-full p-2 transition-[background-color,scale] duration-200 hover:bg-brand-on-primary/10 active:scale-90 focus-visible:outline-2 focus-visible:outline-brand-on-primary"
          >
            <ChevronLeftIcon className="size-6" />
          </Link>
          <h1 className="truncate text-base font-semibold leading-tight">
            {problem?.titulo || 'Gerenciar Sessões'}
          </h1>
        </div>
        <UserMenuButton
          user={user ?? { id: '', nome: userNome ?? '', possuiFoto: false }}
          className="ring-2 ring-brand-on-primary/20"
        />
      </div>
    </header>
  );
}
