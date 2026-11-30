import { formatDayShortMonth } from '@/utils/date';

// "Sessão 1 · 22 nov": the same session line on every feedback card.
export function sessionSubtitle(titulo?: string | null, data?: string | null): string | undefined {
  const parts = [titulo, data ? formatDayShortMonth(data) : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}
