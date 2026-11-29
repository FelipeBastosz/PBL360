import { useNavigate, useParams } from 'react-router-dom';
import { BackHeader } from '@/components/layout/BackHeader';
import { PAGE_CONTAINER_CLASS } from '@/components/ui/cardStyles';
import { Alert } from '@/components/ui/Alert';
import { Spinner } from '@/components/ui/Spinner';
import { formatGrade } from '@/utils/formatGrade';
import { EvaluationComponentGrades } from './EvaluationComponentGrades';
import { FeedbackCard } from './FeedbackCard';
import { FeedbackEmptyState } from './FeedbackEmptyState';
import { GradeChangeNotice } from './GradeChangeNotice';
import { GeneralFeedbackSection } from './ProblemFeedbackSections';
import { useProblemFeedbacks } from './useProblemFeedbacks';
import type { ReceivedProblemFeedbacksResponse, ReceivedSessionFeedback } from '@/types/feedback';
import { cn } from '@/utils/cn';

function SessionItem({ item }: { item: ReceivedSessionFeedback }) {
  if (!item.feedback && item.avaliacoes) {
    return (
      <div className="flex flex-col gap-2 rounded-2xl border border-border-subtle bg-elevated p-4 shadow-sm">
        <span className="text-xs font-semibold text-muted uppercase tracking-wider">
          {item.rotulo}
        </span>
        <GradeChangeNotice alteracao={item.alteracaoNota} />
        <EvaluationComponentGrades avaliacoes={item.avaliacoes} />
      </div>
    );
  }
  if (!item.feedback) {
    return (
      <div className="flex flex-col gap-2 rounded-2xl border border-dashed border-border bg-elevated p-4">
        <span className="text-xs font-semibold text-muted uppercase tracking-wider">
          {item.rotulo}
        </span>
        <p className="text-sm text-muted">Feedback ainda não disponível para esta sessão.</p>
      </div>
    );
  }
  return (
    <FeedbackCard
      autor={item.feedback.autor}
      texto={item.feedback.texto}
      criadoEm={item.feedback.criadoEm}
      editadoEm={item.feedback.editadoEm}
      novo={item.feedback.novo}
      nota={item.feedback.nota}
      tag={item.rotulo}
      avaliacoes={item.feedback.avaliacoes}
    >
      <GradeChangeNotice alteracao={item.alteracaoNota ?? item.feedback.alteracaoNota} />
    </FeedbackCard>
  );
}

function FeedbacksList({ data }: { data: ReceivedProblemFeedbacksResponse }) {
  return (
    <div className="flex flex-col gap-6">
      {typeof data.notaFinal === 'number' && Number.isFinite(data.notaFinal) && (
        <section aria-label="Nota Final" className="flex justify-end">
          <span
            data-testid="feedback-nota-final"
            className="rounded-lg border border-brand-border bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand-accent"
          >
            Nota final {formatGrade(data.notaFinal)}
          </span>
        </section>
      )}
      {data.geral && <GeneralFeedbackSection feedback={data.geral} />}
      {data.sessoes.length > 0 && (
        <section aria-label="Feedbacks por Sessão" className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-brand-accent uppercase tracking-wider">
            Por Sessão
          </h2>
          <div className="flex flex-col gap-3">
            {data.sessoes.map((item) => (
              <SessionItem key={item.sessaoId} item={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function ProblemFeedbacksPage() {
  const { roomId, problemId } = useParams<{ roomId: string; problemId: string }>();
  const navigate = useNavigate();
  const { data, isLoading, error } = useProblemFeedbacks(roomId, problemId);
  const isEmpty =
    !data?.geral &&
    (!data?.sessoes || data.sessoes.length === 0) &&
    (typeof data?.notaFinal !== 'number' || !Number.isFinite(data.notaFinal));

  return (
    <div className="min-h-dvh bg-surface pb-12">
      <BackHeader
        title="Feedbacks do Problema"
        subtitle="Histórico completo"
        onBack={() => navigate(`/turmas/${roomId}/problemas/${problemId}`)}
      />
      <main className={cn(PAGE_CONTAINER_CLASS, 'mt-6 flex flex-col gap-6')}>
        {isLoading ? (
          <div className="mt-8 flex justify-center">
            <Spinner className="size-8 text-brand-accent" />
          </div>
        ) : error ? (
          <Alert tone="error">{error}</Alert>
        ) : isEmpty || !data ? (
          <FeedbackEmptyState message="Nenhum feedback disponível para este problema ainda." />
        ) : (
          <FeedbacksList data={data} />
        )}
      </main>
    </div>
  );
}
