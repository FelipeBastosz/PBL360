import { type ReactNode, useState } from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { cn } from '@/utils/cn';
import { CARD_CLASS } from './cardStyles';

type AccordionCardProps = {
  id: string;
  title: string;
  icon: ReactNode;
  summary: string;
  children: ReactNode;
};

export function AccordionCard({ id, title, icon, summary, children }: AccordionCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const titleId = `${id}-title`;
  const panelId = `${id}-panel`;

  return (
    <section aria-labelledby={titleId} className={CARD_CLASS}>
      <h2 id={titleId} className="m-0">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => setIsOpen((open) => !open)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-subtle/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-accent"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-accent">
              {icon}
            </span>
            <span className="truncate text-base font-bold text-ink">{title}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2 text-sm text-muted">
            <span>{summary}</span>
            <ChevronDownIcon
              className={cn('size-5 transition-transform duration-200', isOpen && 'rotate-180')}
              aria-hidden
            />
          </span>
        </button>
      </h2>
      <div
        id={panelId}
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
          isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          {isOpen && (
            <div className="flex animate-fade-up flex-col gap-3 border-t border-border-subtle p-4 [animation-duration:180ms]">
              {children}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
