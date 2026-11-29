import { ApiProperty } from '@nestjs/swagger';

export class ProblemAttachmentUploaderDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ example: 'Ana Souza' }) nome: string;
}

export class ProblemAttachmentResponseDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ example: 'Material de apoio.pdf' }) nomeArquivo: string;
  @ApiProperty({ example: 'application/pdf' }) tipo: string;
  @ApiProperty({ description: 'Tamanho em bytes.', example: 245_812 }) tamanho: number;
  @ApiProperty({ type: ProblemAttachmentUploaderDto }) enviadoPor: ProblemAttachmentUploaderDto;
  @ApiProperty({ format: 'date-time' }) enviadoEm: Date;
}

export class UploadProblemAttachmentDto {
  @ApiProperty({ type: 'string', format: 'binary', description: 'PDF de até 10 MB.' })
  arquivo: unknown;
}
