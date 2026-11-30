import { LockClosedIcon, CalendarIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import type { SessionReleasesResponse, EvaluationReleaseInfo } from '@/types/session';
import { cn } from '@/utils/cn';
import { formatDeadline } from '@/utils/date';

type CardProps = {
  releases: SessionReleasesResponse | null;
  onToggle: (type: 'autoavaliacao' | 'pares') => void;
  isAttendancePending: boolean;
  isLoading: boolean;
  className?: string;
};

function calculateSubmissionsCount(
  info: EvaluationReleaseInfo,
  isPares: boolean,
  totalAlunosConhecido?: number,
) {
  if (!isPares) {
    return { enviadas: Math.min(info.enviadas, info.esperadas), esperadas: info.esperadas };
  }

  if (totalAlunosConhecido && totalAlunosConhecido > 1) {
    const totalAlunos = totalAlunosConhecido;
    const paresPorAluno = totalAlunos - 1;
    const concluidos = Math.min(Math.floor(info.enviadas / paresPorAluno), totalAlunos);
    return { enviadas: concluidos, esperadas: totalAlunos };
  }

  const discriminant = 1 + 4 * info.esperadas;
  const sqrtD = Math.round(Math.sqrt(discriminant));

  if (sqrtD * sqrtD === discriminant && info.esperadas > 1) {
    const totalAlunos = (1 + sqrtD) / 2;
    const paresPorAluno = totalAlunos - 1;
    const concluidos = Math.min(Math.floor(info.enviadas / paresPorAluno), totalAlunos);
    return { enviadas: concluidos, esperadas: totalAlunos };
  }

  return { enviadas: Math.min(info.enviadas, info.esperadas), esperadas: info.esperadas };
}

type ToggleRowProps = {
  label: string;
  switchLabel?: string;
  description: string;
  info: EvaluationReleaseInfo | undefined;
  isDisabled: boolean;
  isPares?: boolean;
  totalAlunosBase?: number;
  onToggle: () => void;
};

function EvaluationSwitch({
  label,
  isLiberada,
  isDisabled,
  onToggle,
}: {
  label: string;
  isLiberada: boolean;
  isDisabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isLiberada}
      aria-label={label}
      disabled={isDisabled}
      onClick={onToggle}
      className={`relative h-6 w-11 shrink-0 after:absolute after:inset-x-0 after:-inset-y-2.5 rounded-full transition-colors ${
        isDisabled
          ? 'cursor-not-allowed opacity-40 bg-border'
          : isLiberada
            ? 'bg-success cursor-pointer'
            : 'bg-border cursor-pointer'
      }`}
    >
      <span
        className={`block size-5 rounded-full bg-white shadow-sm transition-transform ${isLiberada ? 'translate-x-5' : 'translate-x-0.5'}`}
      />
    </button>
  );
}

function EvaluationReleaseStatus({
  stats,
  prazo,
}: {
  stats: { enviadas: number; esperadas: number };
  prazo: string | null;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-1 border-t border-border-subtle pt-2 text-xs text-muted">
      <span className="font-semibold text-brand-accent">
        {stats.enviadas} de {stats.esperadas}{' '}
        {stats.esperadas === 1 ? 'aluno enviou' : 'alunos enviaram'}
      </span>
      <span className="flex items-center gap-1 text-[11px]">
        <CalendarIcon className="size-3.5" />
        {formatDeadline(prazo)}
      </span>
    </div>
  );
}

function EvaluationToggleRow({
  label,
  switchLabel,
  description,
  info,
  isDisabled,
  isPares = false,
  totalAlunosBase,
  onToggle,
}: ToggleRowProps) {
  const isLiberada = Boolean(info?.liberada);
  const stats = info ? calculateSubmissionsCount(info, isPares, totalAlunosBase) : null;

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-surface/60 px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-ink">
            {isDisabled && <LockClosedIcon className="size-4 shrink-0 text-muted" />}
            <span>{label}</span>
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>
        </div>
        <EvaluationSwitch
          label={switchLabel ?? label}
          isLiberada={isLiberada}
          isDisabled={isDisabled}
          onToggle={onToggle}
        />
      </div>
      {isLiberada && stats && info && <EvaluationReleaseStatus stats={stats} prazo={info.prazo} />}
    </div>
  );
}

function PendingAttendanceBanner() {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-warning-line bg-warning-soft p-3 text-xs text-warning">
      <ExclamationTriangleIcon className="mt-0.5 size-4 shrink-0 text-warning" />
      <span>
        Salve a chamada da sessão primeiro para definir os alunos participantes e liberar as
        avaliações.
      </span>
    </div>
  );
}

export function SessionEvaluationsCard({
  releases,
  onToggle,
  isAttendancePending,
  isLoading,
  className,
}: CardProps) {
  const totalAlunosBase = releases?.autoavaliacao?.esperadas;

  return (
    <div
      className={cn(
        'relative flex flex-col gap-4 rounded-2xl border border-border-subtle bg-elevated p-5 shadow-sm',
        className,
      )}
    >
      <div>
        <h3 className="text-base font-bold text-brand-accent">Autoavaliação e pares</h3>
        <p className="mt-0.5 text-xs text-muted">
          Liberar formulários de avaliação dos alunos para esta sessão.
        </p>
      </div>
      {isAttendancePending && <PendingAttendanceBanner />}
      <div className="flex flex-1 flex-col justify-center gap-3">
        <EvaluationToggleRow
          label="Autoavaliação"
          switchLabel="Autoavaliação dos alunos"
          description="Cada aluno avalia o próprio desempenho."
          info={releases?.autoavaliacao}
          isDisabled={isAttendancePending || isLoading}
          onToggle={() => onToggle('autoavaliacao')}
        />
        <EvaluationToggleRow
          label="Avaliação entre pares"
          description="Cada aluno avalia os colegas da sessão."
          info={releases?.pares}
          isPares={true}
          totalAlunosBase={totalAlunosBase}
          isDisabled={isAttendancePending || isLoading}
          onToggle={() => onToggle('pares')}
        />
      </div>
    </div>
  );
}
