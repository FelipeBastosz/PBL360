import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { FeedbackScope } from '../enums/feedback-scope.enum';
import { FeedbackRevision } from './feedback-revision.entity';

export interface CreateFeedbackProps {
  authorId: string;
  problemId: string;
  recipientId?: string | null;
  sessionId?: string | null;
  scope: FeedbackScope;
  score?: number | null;
  text: string;
}

@Entity('feedback')
@Index('UQ_feedback_problem_general', ['problemId'], {
  unique: true,
  where: `"escopo" = 'PROBLEMA'`,
})
@Index('UQ_feedback_session_student', ['sessionId', 'recipientId'], {
  unique: true,
  where: `"escopo" = 'SESSAO'`,
})
@Index('UQ_feedback_student_problem_null_session', ['problemId', 'recipientId'], {
  unique: true,
  where: `"escopo" = 'ALUNO' AND "sessao_id" IS NULL`,
})
@Index('UQ_feedback_student_problem_session', ['problemId', 'recipientId', 'sessionId'], {
  unique: true,
  where: `"escopo" = 'ALUNO' AND "sessao_id" IS NOT NULL`,
})
export class Feedback {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'autor_id', type: 'uuid' })
  authorId: string;

  @Column({ name: 'problema_id', type: 'uuid' })
  problemId: string;

  @Column({ name: 'destinatario_id', type: 'uuid', nullable: true })
  recipientId: string | null;

  @Column({ name: 'sessao_id', type: 'uuid', nullable: true })
  sessionId: string | null;

  @Column({ name: 'escopo', type: 'enum', enum: FeedbackScope })
  scope: FeedbackScope;

  @Column({ name: 'nota', type: 'numeric', precision: 5, scale: 2, nullable: true })
  score: number | null;

  @Column({ name: 'texto', type: 'text' })
  text: string;

  @CreateDateColumn({ name: 'criado_em', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'editado_em', type: 'timestamptz', nullable: true })
  editedAt: Date | null;

  justification?: string | null;

  static create(props: CreateFeedbackProps): Feedback {
    const feedback = new Feedback();
    feedback.authorId = props.authorId;
    feedback.problemId = props.problemId;
    feedback.recipientId = props.recipientId ?? null;
    feedback.sessionId = props.sessionId ?? null;
    feedback.scope = props.scope;
    feedback.score = props.score ?? null;
    feedback.text = props.text.trim();
    feedback.createdAt = new Date();
    feedback.editedAt = null;
    return feedback;
  }

  update(
    newScore: number | null,
    newText: string,
    editorId: string,
    justification?: string | null,
  ): FeedbackRevision {
    const revision = FeedbackRevision.create({
      feedbackId: this.id,
      previousScore: this.score,
      previousText: this.text,
      editedBy: editorId,
      justification,
    });

    this.score = newScore;
    this.text = newText.trim();
    this.authorId = editorId;
    this.editedAt = new Date();
    this.justification = justification ?? null;

    return revision;
  }
}
