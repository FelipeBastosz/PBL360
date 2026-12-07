import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RoomStudentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  nome!: string;

  @ApiPropertyOptional({ format: 'email', description: 'Retornado apenas para professores.' })
  email?: string;

  @ApiPropertyOptional({ nullable: true, description: 'Retornado apenas para professores.' })
  matricula?: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  dataEntrada!: Date;
}
