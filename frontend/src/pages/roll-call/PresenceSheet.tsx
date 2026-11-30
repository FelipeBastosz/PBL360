import { useId, useState } from 'react';
import { CheckIcon, ClockIcon, LockClosedIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { Sheet } from '@/components/ui/Sheet';
import { useStudentObservations } from '@/hooks/useStudentObservations';
import type { AttendanceStatus, RollCallStudent } from '@/types/session';
import { cn } from '@/utils/cn';
import { STATUS_LABEL } from './attendanceLabels';
import { JustificationForm } from './JustificationForm';
import { StudentAvatar } from './StudentAvatar';
import { StudentObservationsTab } from './StudentObservationsTab';

type SheetTab = 'attendance' | 'observations';

type PresenceSheetProps = {
  sessionId: string;
  student: RollCallStudent | null;
  onClose: () => void;
  onStatus: (status: AttendanceStatus, justificativa?: string) => void;
  onUnseat: () => void;
  onAssignRole: () => void;
  onOpenMoreTags: (student: RollCallStudent) => void;
};

const OPTION_STYLE: Record<AttendanceStatus, { Icon: typeof CheckIcon; active: string }> = {
  PRESENTE: { Icon: CheckIcon, active: 'border-success bg-success-soft text-success' },
  ATRASADO: { Icon: ClockIcon, active: 'border-warning-line bg-warning-soft text-warning' },
  JUSTIFICADO: {
    Icon: LockClosedIcon,
    active: 'border-brand-accent bg-brand-soft text-brand-accent',
  },
  AUSENTE: { Icon: XMarkIcon, active: 'border-danger bg-danger-soft text-danger' },
};

function describe(student: RollCallStudent) {
  const status = student.status ? STATUS_LABEL[student.status] : 'Sem registro';
  return student.lugar === null ? `Fora da mesa • ${status}` : `Lugar ${student.lugar} • ${status}`;
}

type StatusOptionsProps = {
  options: AttendanceStatus[];
  current: AttendanceStatus | null;
  onPick: (status: AttendanceStatus) => void;
};

function StatusOptions({ options, current, onPick }: StatusOptionsProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Presença"
      className={cn('grid gap-2', options.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}
    >
      {options.map((status) => {
        const { Icon, active } = OPTION_STYLE[status];
        return (
          <button
            key={status}
            type="button"
            role="radio"
            aria-checked={current === status}
            onClick={() => onPick(status)}
            className={cn(
              'flex h-12 min-w-0 items-center justify-center gap-1 rounded-xl border px-1 text-[0.8125rem] font-semibold sm:gap-1.5 sm:text-sm transition-[background-color,border-color,color,scale] duration-200 active:scale-95 focus-visible:outline-2 focus-visible:outline-brand-accent',
              current === status ? active : 'border-border bg-elevated text-muted hover:bg-subtle',
            )}
          >
            <Icon className="size-4 shrink-0 max-[359px]:hidden" strokeWidth={2.5} aria-hidden />
            {STATUS_LABEL[status]}
          </button>
        );
      })}
    </div>
  );
}

function SeatedActions({
  onAssignRole,
  onUnseat,
}: Pick<PresenceSheetProps, 'onAssignRole' | 'onUnseat'>) {
  return (
    <>
      <button
        type="button"
        onClick={onAssignRole}
        className="h-12 rounded-xl border border-warning-line bg-warning-soft font-semibold text-warning transition-[scale] duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-warning"
      >
        Atribuir papel na sessão
      </button>
      <button
        type="button"
        onClick={onUnseat}
        className="h-12 rounded-xl border border-border bg-elevated font-semibold text-muted transition-[background-color,scale] duration-200 hover:bg-subtle active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-brand-accent"
      >
        Tirar da mesa
      </button>
    </>
  );
}

function SheetTabs({
  activeTab,
  totalObservations,
  baseId,
  onSelect,
}: {
  activeTab: SheetTab;
  totalObservations: number;
  baseId: string;
  onSelect: (tab: SheetTab) => void;
}) {
  const tabClass = (selected: boolean) =>
    cn(
      'flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-brand-accent',
      selected ? 'bg-elevated text-brand-accent shadow-xs' : 'text-muted hover:text-ink',
    );
  const tabProps = (tab: SheetTab, label: string) => ({
    id: `${baseId}-tab-${tab}`,
    role: 'tab' as const,
    'aria-selected': activeTab === tab,
    'aria-controls': `${baseId}-panel-${tab}`,
    onClick: () => onSelect(tab),
    className: tabClass(activeTab === tab),
    title: label,
  });

  return (
    <div
      role="tablist"
      aria-label="Seções do aluno"
      className="grid grid-cols-2 rounded-2xl bg-subtle p-1"
    >
      <button type="button" {...tabProps('attendance', 'Chamada')}>
        Chamada
      </button>
      <button type="button" {...tabProps('observations', 'Observações')}>
        <span>Observações</span>
        {totalObservations > 0 && (
          <span
            aria-label={totalObservations === 1 ? '1 marcação' : `${totalObservations} marcações`}
            className="flex h-5 min-w-5 items-center justify-center rounded-full border border-border bg-brand-primary px-1.5 text-[11px] font-bold text-brand-on-primary tabular-nums"
          >
            {totalObservations}
          </span>
        )}
      </button>
    </div>
  );
}

function AttendanceTabPanel({
  panelId,
  tabId,
  student,
  onStatus,
  onUnseat,
  onAssignRole,
}: {
  panelId: string;
  tabId: string;
  student: RollCallStudent;
  onStatus: (status: AttendanceStatus, justificativa?: string) => void;
  onUnseat: () => void;
  onAssignRole: () => void;
}) {
  const [isJustifying, setIsJustifying] = useState(false);
  const isSeated = student.lugar !== null;
  const options: AttendanceStatus[] = isSeated
    ? ['PRESENTE', 'ATRASADO', 'JUSTIFICADO']
    : ['PRESENTE', 'ATRASADO', 'JUSTIFICADO', 'AUSENTE'];

  function pick(status: AttendanceStatus) {
    setIsJustifying(status === 'JUSTIFICADO');
    if (status !== 'JUSTIFICADO') onStatus(status);
  }

  return (
    <div id={panelId} role="tabpanel" aria-labelledby={tabId} className="flex flex-col gap-3">
      <StatusOptions
        options={options}
        current={isJustifying ? 'JUSTIFICADO' : student.status}
        onPick={pick}
      />
      {isJustifying ? (
        <JustificationForm
          initialValue={student.justificativa ?? ''}
          onCancel={() => setIsJustifying(false)}
          onConfirm={(text) => onStatus('JUSTIFICADO', text)}
        />
      ) : (
        isSeated && <SeatedActions onAssignRole={onAssignRole} onUnseat={onUnseat} />
      )}
    </div>
  );
}

function PresenceSheetContent(
  props: Omit<PresenceSheetProps, 'student'> & { student: RollCallStudent },
) {
  const { sessionId, student, onClose, onStatus, onUnseat, onAssignRole, onOpenMoreTags } = props;
  const [activeTab, setActiveTab] = useState<SheetTab>('attendance');
  const baseId = useId();
  const observations = useStudentObservations(sessionId, student.alunoId);

  return (
    <Sheet
      isOpen
      title={student.nome}
      description={describe(student)}
      leading={<StudentAvatar student={student} className="size-12 text-base" />}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        <SheetTabs
          activeTab={activeTab}
          totalObservations={observations.totalCount}
          baseId={baseId}
          onSelect={setActiveTab}
        />
        {activeTab === 'attendance' ? (
          <AttendanceTabPanel
            panelId={`${baseId}-panel-attendance`}
            tabId={`${baseId}-tab-attendance`}
            student={student}
            onStatus={onStatus}
            onUnseat={onUnseat}
            onAssignRole={onAssignRole}
          />
        ) : (
          <div
            id={`${baseId}-panel-observations`}
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-observations`}
          >
            <StudentObservationsTab
              state={observations}
              onOpenMoreTags={() => onOpenMoreTags(student)}
            />
          </div>
        )}
      </div>
    </Sheet>
  );
}

export function PresenceSheet({ student, ...rest }: PresenceSheetProps) {
  if (!student) return null;
  return <PresenceSheetContent student={student} {...rest} />;
}
