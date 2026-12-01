import type { ProblemDelivery } from '@/types/problem';
import { formatDateTime } from '@/utils/date';

export function DeliveryInfo({ delivery }: { delivery: ProblemDelivery }) {
  return (
    <>
      <a
        href={delivery.url}
        target="_blank"
        rel="noopener noreferrer"
        className="break-all text-sm font-medium text-brand-accent underline-offset-4 hover:underline"
      >
        {delivery.url}
      </a>
      <span className="text-xs text-muted">Enviado em {formatDateTime(delivery.enviadoEm)}</span>
    </>
  );
}
