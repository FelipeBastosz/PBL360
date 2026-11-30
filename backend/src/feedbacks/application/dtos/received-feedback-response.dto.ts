import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class FeedbackAuthorDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  nome!: string;
}

export class ReceivedComponentGradeDto {
  @ApiProperty({ type: Number, nullable: true })
  nota!: number | null;

  @ApiProperty()
  situacao!: string;

  @ApiPropertyOptional({ enum: ['FORMULARIO', 'PLANNING_POKER'] })
  origem?: 'FORMULARIO' | 'PLANNING_POKER';
}

export class ReceivedSessionComponentsDto {
  @ApiProperty({ enum: ['AUTOAVALIACAO', 'PARES'] })
  modalidade!: 'AUTOAVALIACAO' | 'PARES';

  @ApiProperty({ type: ReceivedComponentGradeDto, nullable: true })
  autoavaliacao!: ReceivedComponentGradeDto | null;

  @ApiProperty({ type: ReceivedComponentGradeDto, nullable: true })
  pares!: ReceivedComponentGradeDto | null;
}

export class ReceivedGradeChangeDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Justificativa registrada pelo tutor ao alterar a nota.',
  })
  justificativa!: string | null;

  @ApiProperty({ type: String, format: 'date-time', description: 'Data da alteração da nota.' })
  alteradaEm!: Date;
}

export class ReceivedFeedbackResponseDto {
  @ApiProperty({ format: 'uuid', nullable: true })
  id!: string | null;

  @ApiProperty({ type: FeedbackAuthorDto })
  autor!: FeedbackAuthorDto;

  @ApiProperty({ type: String, nullable: true })
  texto!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  criadoEm!: Date;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  editadoEm!: Date | null;

  @ApiProperty({
    description: 'Verdadeiro na requisição que registra a primeira leitura; falso nas seguintes.',
  })
  novo!: boolean;

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Nota associada, disponível após o envio da avaliação do tutor para o aluno. Nula antes da liberação ou quando não houver nota.',
  })
  nota!: number | null;

  @ApiPropertyOptional({
    type: ReceivedGradeChangeDto,
    nullable: true,
    description:
      'Somente no feedback de sessão: alteração mais recente da nota da sessão feita pelo tutor (ajuste de critério, autoavaliação, pares ou Planning Poker). Nula quando a nota não foi alterada ou ainda não foi liberada. O histórico completo não é exposto.',
  })
  alteracaoNota?: ReceivedGradeChangeDto | null;

  @ApiPropertyOptional({
    type: ReceivedSessionComponentsDto,
    description: 'Notas de autoavaliação e de pares (formulário ou Planning Poker) da sessão.',
  })
  avaliacoes?: ReceivedSessionComponentsDto;
}
