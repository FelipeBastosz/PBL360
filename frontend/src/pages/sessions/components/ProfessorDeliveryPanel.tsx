import type { ProblemDelivery } from '@/types/problem';
import type { RoomStudent } from '@/types/room';
import { type DeliveredStudent, groupStudentsByDelivery } from '@/utils/problemDelivery';
import { DeliveryInfo } from './DeliveryInfo';

type ProfessorDeliveryPanelProps = {
  students: RoomStudent[];
  deliveries: ProblemDelivery[];
};

const LIST_CLASS = 'flex max-h-72 flex-col gap-2 overflow-y-auto pr-1';

function DeliveredList({ items }: { items: DeliveredStudent[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-ink">Entregaram ({items.length})</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted">Nenhum aluno enviou a entrega ainda.</p>
      ) : (
        <ul aria-label="Alunos que entregaram" className={LIST_CLASS}>
          {items.map(({ student, delivery }) => (
            <li key={student.id} className="flex flex-col gap-1 rounded-xl bg-subtle/60 p-3">
              <span className="text-sm font-semibold text-ink">{student.nome}</span>
              <DeliveryInfo delivery={delivery} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PendingList({ students }: { students: RoomStudent[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-ink">Pendentes ({students.length})</h3>
      {students.length === 0 ? (
        <p className="text-sm text-muted">Todos os alunos enviaram a entrega.</p>
      ) : (
        <ul aria-label="Alunos com entrega pendente" className={LIST_CLASS}>
          {students.map((student) => (
            <li key={student.id} className="rounded-xl border border-border-subtle px-3 py-2">
              <span className="text-sm text-ink">{student.nome}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ProfessorDeliveryPanel({ students, deliveries }: ProfessorDeliveryPanelProps) {
  if (students.length === 0) {
    return <p className="py-2 text-center text-sm text-muted">Nenhum aluno na turma ainda.</p>;
  }
  const { delivered, pending } = groupStudentsByDelivery(students, deliveries);
  return (
    <div className="flex flex-col gap-4">
      <DeliveredList items={delivered} />
      <PendingList students={pending} />
    </div>
  );
}
