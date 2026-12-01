import { ChevronLeftIcon } from '@heroicons/react/24/outline';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PAGE_CONTAINER_CLASS } from '@/components/ui/cardStyles';
import { cn } from '@/utils/cn';

export type FlowShellSize = 'compact' | 'medium' | 'wide';

const SIZE_CLASSES: Record<FlowShellSize, string> = {
  compact: 'max-w-sm sm:max-w-md',
  medium: 'max-w-sm sm:max-w-lg',
  wide: 'max-w-sm sm:max-w-xl',
};

type FlowShellProps = {
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  backTo: string;
  backLabel?: string;
  size?: FlowShellSize;
  children: ReactNode;
};

export function FlowShell({
  title,
  subtitle,
  trailing,
  backTo,
  backLabel = 'Voltar',
  size = 'compact',
  children,
}: FlowShellProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <header className="sticky top-0 z-10 border-b border-brand-primary-border bg-brand-primary text-brand-on-primary shadow-[0_6px_18px_-12px_var(--color-brand-shadow)]">
        <div className={cn(PAGE_CONTAINER_CLASS, 'flex h-16 items-center justify-between gap-3')}>
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to={backTo}
              aria-label={backLabel}
              className="-ml-1 shrink-0 rounded-full p-2 transition-[background-color,scale] duration-200 hover:bg-brand-on-primary/10 active:scale-90 focus-visible:outline-2 focus-visible:outline-brand-on-primary"
            >
              <ChevronLeftIcon className="size-6" aria-hidden />
            </Link>
            <div className="flex min-w-0 flex-col animate-slide-down">
              <h1 className="truncate text-base font-semibold leading-tight sm:text-lg">{title}</h1>
              {subtitle && (
                <span className="truncate text-xs text-brand-on-primary/75">{subtitle}</span>
              )}
            </div>
          </div>
          {trailing && <div className="shrink-0 animate-pop-in">{trailing}</div>}
        </div>
      </header>
      <main className="flex flex-1 justify-center px-6 py-6 sm:items-start sm:py-8 lg:py-10">
        <div
          className={cn(
            'w-full sm:rounded-[20px] sm:border sm:border-border-subtle sm:bg-elevated sm:p-8 sm:shadow-[0_4px_24px_rgb(0_0_0/0.12)]',
            SIZE_CLASSES[size],
          )}
        >
          {children}
        </div>
      </main>
    </div>
  );
}
