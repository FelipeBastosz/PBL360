import type { useSessionRoles } from '@/hooks/useSessionRoles';
import type { useTableInteractions } from '@/hooks/useTableInteractions';
import { useToast } from '@/hooks/useToast';
import type { AttendanceStatus, RollCallStudent, SessionRole } from '@/types/session';
import { setAttendance, unseatStudent, type RollCallBoard } from '@/utils/rollCallBoard';
import { PresenceSheet } from './PresenceSheet';
import { RoleSheet } from './RoleSheet';

type RollCallPanelsProps = {
  sessionId: string;
  board: RollCallBoard;
  change: (update: (board: RollCallBoard) => RollCallBoard) => void;
  table: ReturnType<typeof useTableInteractions>;
  roles: ReturnType<typeof useSessionRoles>;
  onOpenMoreTags: (student: RollCallStudent) => void;
};

export function RollCallPanels(props: RollCallPanelsProps) {
  const { sessionId, board, change, table, roles, onOpenMoreTags } = props;
  const { notify } = useToast();
  const find = (id: string | null) =>
    board.students.find((student) => student.alunoId === id) ?? null;
  const panelStudent = find(table.panelId);
  const roleStudent = find(table.roleId);

  function setStatus(status: AttendanceStatus, justificativa?: string) {
    if (!panelStudent) return;
    change((current) => setAttendance(current, panelStudent.alunoId, status, justificativa));
    if (status === 'JUSTIFICADO' || status === 'AUSENTE') table.closePanel();
  }

  async function assignRole(role: SessionRole | null, _score: number | null, transfer: boolean) {
    const result = await roles.assign({ studentId: roleStudent!.alunoId, role, transfer });
    if (result.ok)
      notify({ tone: 'success', message: role ? 'Papel atribuído.' : 'Papel removido.' });
    return result;
  }

  return (
    <>
      <PresenceSheet
        key={panelStudent?.alunoId ?? 'none'}
        sessionId={sessionId}
        student={panelStudent}
        onClose={table.closePanel}
        onStatus={setStatus}
        onUnseat={() => {
          change((current) => unseatStudent(current, panelStudent!.alunoId));
          table.closePanel();
        }}
        onAssignRole={table.openRole}
        onOpenMoreTags={onOpenMoreTags}
      />
      {roleStudent && (
        <RoleSheet
          key={roleStudent.alunoId}
          student={roleStudent}
          current={roles.roleOf(roleStudent.alunoId)}
          onClose={table.closeRole}
          onConfirm={assignRole}
        />
      )}
    </>
  );
}
