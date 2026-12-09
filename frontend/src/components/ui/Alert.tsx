import {
  CheckCircleIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline';
import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export type AlertTone = 'success' | 'error' | 'warning' | 'info';
export type AlertSurface = 'soft' | 'solid';

type AlertProps = {
  tone: AlertTone;
  surface?: AlertSurface;
  children: ReactNode;
  className?: string;
};

type ToneConfig = {
  soft: string;
  solid: string;
  Icon: typeof CheckCircleIcon;
};

const TONES: Record<AlertTone, ToneConfig> = {
  success: {
    soft: 'border-success/30 text-success bg-success-soft',
    solid: 'border-success/50 text-success bg-success-surface',
    Icon: CheckCircleIcon,
  },
  error: {
    soft: 'border-danger/30 text-danger bg-danger-soft',
    solid: 'border-danger/50 text-danger bg-danger-surface',
    Icon: ExclamationCircleIcon,
  },
  warning: {
    soft: 'border-warning-line text-warning bg-warning-soft',
    solid: 'border-warning-line text-warning bg-warning-surface',
    Icon: ExclamationTriangleIcon,
  },
  info: {
    soft: 'border-brand-border text-brand-accent bg-brand-soft',
    solid: 'border-brand-border text-brand-accent bg-brand-soft',
    Icon: InformationCircleIcon,
  },
};

export function Alert({ tone, surface = 'soft', children, className }: AlertProps) {
  const { [surface]: toneClassName, Icon } = TONES[tone];

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      className={cn(
        'flex items-start gap-2 rounded-xl border p-3 text-sm',
        toneClassName,
        className,
      )}
    >
      <Icon className="mt-px size-5 shrink-0" aria-hidden />
      <div className="flex-1">{children}</div>
    </div>
  );
}
