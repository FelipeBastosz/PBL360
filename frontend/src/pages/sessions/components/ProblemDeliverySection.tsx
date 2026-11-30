import { InboxArrowDownIcon } from '@heroicons/react/24/outline';
import { AccordionCard } from '@/components/ui/AccordionCard';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { useProblemDeliveries } from '@/hooks/useProblemDeliveries';
import { groupStudentsByDelivery } from '@/utils/problemDelivery';
import { ProfessorDeliveryPanel } from './ProfessorDeliveryPanel';
import { StudentDeliveryPanel } from './StudentDeliveryPanel';

type ProblemDeliverySectionProps = {
  roomId: string;
  problemId: string;
  isProfessor: boolean;
};

type DeliveryState = ReturnType<typeof useProblemDeliveries>;

function deliverySummary(state: DeliveryState, isProfessor: boolean): string {
  if (state.isLoading) return 'Carregando...';
  if (state.error) return 'Erro ao carregar';
  if (!isProfessor) return state.myDelivery ? 'Entregue' : 'Pendente';
  const { delivered } = groupStudentsByDelivery(state.students, state.deliveries);
  return `${delivered.length}/${state.students.length} entregues`;
}

type DeliveryBodyProps = { state: DeliveryState; isProfessor: boolean; problemKey: string };

function DeliveryBody({ state, isProfessor, problemKey }: DeliveryBodyProps) {
  if (state.isLoading) {
    return (
      <Spinner
        className="mx-auto size-6 text-brand-accent"
        label="Carregando entrega do problema"
      />
    );
  }
  if (state.error) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="error">{state.error}</Alert>
        <Button
          type="button"
          variant="outline"
          onClick={state.refetch}
          className="self-start !h-9 !w-auto px-4 text-sm"
        >
          Tentar novamente
        </Button>
      </div>
    );
  }
  if (isProfessor) {
    return <ProfessorDeliveryPanel students={state.students} deliveries={state.deliveries} />;
  }
  return (
    <StudentDeliveryPanel
      key={problemKey}
      delivery={state.myDelivery}
      isSubmitting={state.isSubmitting}
      submitError={state.submitError}
      onSubmit={state.submit}
      onClearSubmitError={state.clearSubmitError}
    />
  );
}

export function ProblemDeliverySection({
  roomId,
  problemId,
  isProfessor,
}: ProblemDeliverySectionProps) {
  const state = useProblemDeliveries(roomId, problemId, isProfessor);

  if (!roomId || !problemId) return null;

  return (
    <AccordionCard
      id="problem-delivery"
      title="Entrega do Problema"
      icon={<InboxArrowDownIcon className="size-5" aria-hidden />}
      summary={deliverySummary(state, isProfessor)}
    >
      <DeliveryBody state={state} isProfessor={isProfessor} problemKey={`${roomId}:${problemId}`} />
    </AccordionCard>
  );
}
