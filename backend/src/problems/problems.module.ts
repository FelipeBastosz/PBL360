import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { RoomsModule } from '@/rooms/rooms.module';
import { PerformanceTablesModule } from '@/performance-tables/performance-tables.module';

import { CreateProblemUseCase } from './application/use-cases/create-problem.use-case';
import { DeleteProblemUseCase } from './application/use-cases/delete-problem.use-case';
import { GetProblemDeletionImpactUseCase } from './application/use-cases/get-problem-deletion-impact.use-case';
import { GetProblemUseCase } from './application/use-cases/get-problem.use-case';
import { ListProblemsByRoomUseCase } from './application/use-cases/list-problems-by-room.use-case';
import { UpdateProblemUseCase } from './application/use-cases/update-problem.use-case';
import { GetProblemFormulaUseCase } from './application/use-cases/get-problem-formula.use-case';
import { CustomizeProblemFormulaUseCase } from './application/use-cases/customize-problem-formula.use-case';
import { RestoreDefaultFormulaUseCase } from './application/use-cases/restore-default-formula.use-case';
import { FinalGradeFormulaUseCase } from './application/use-cases/final-grade-formula.use-case';
import { GetTeacherFormulaUseCase } from './application/use-cases/get-teacher-formula.use-case';
import { UpdateTeacherFormulaUseCase } from './application/use-cases/update-teacher-formula.use-case';
import { Problem } from './domain/entities/problem.entity';
import { ProblemAttachment } from './domain/entities/problem-attachment.entity';
import { Formula } from './domain/entities/formula.entity';
import { FormulaComponent } from './domain/entities/formula-component.entity';
import { PROBLEM_REPOSITORY } from './domain/repositories/problem.repository';
import { FORMULA_REPOSITORY } from './domain/repositories/formula.repository';
import { PgProblemRepository } from './infrastructure/database/pg-problem.repository';
import { PgFormulaRepository } from './infrastructure/database/pg-formula.repository';
import { ProblemsController } from './infrastructure/http/problems.controller';
import { ProblemFormulasController } from './infrastructure/http/problem-formulas.controller';
import { FinalGradeFormulaController } from './infrastructure/http/final-grade-formula.controller';
import { TeacherFormulasController } from './infrastructure/http/teacher-formulas.controller';
import { ProblemAttachmentsController } from './infrastructure/http/problem-attachments.controller';
import { ProblemAttachmentAccessService } from './application/services/problem-attachment-access.service';
import { UploadProblemAttachmentUseCase } from './application/use-cases/upload-problem-attachment.use-case';
import { ListProblemAttachmentsUseCase } from './application/use-cases/list-problem-attachments.use-case';
import { DownloadProblemAttachmentUseCase } from './application/use-cases/download-problem-attachment.use-case';
import { DeleteProblemAttachmentUseCase } from './application/use-cases/delete-problem-attachment.use-case';
import { PROBLEM_ATTACHMENT_REPOSITORY } from './domain/repositories/problem-attachment.repository';
import { PgProblemAttachmentRepository } from './infrastructure/database/pg-problem-attachment.repository';

@Module({
  imports: [
    TypeOrmModule.forFeature([Problem, ProblemAttachment, Formula, FormulaComponent]),
    RoomsModule,
    PerformanceTablesModule,
  ],
  controllers: [
    ProblemsController,
    ProblemFormulasController,
    FinalGradeFormulaController,
    TeacherFormulasController,
    ProblemAttachmentsController,
  ],
  providers: [
    CreateProblemUseCase,
    GetProblemUseCase,
    ListProblemsByRoomUseCase,
    UpdateProblemUseCase,
    GetProblemDeletionImpactUseCase,
    DeleteProblemUseCase,
    GetProblemFormulaUseCase,
    CustomizeProblemFormulaUseCase,
    RestoreDefaultFormulaUseCase,
    FinalGradeFormulaUseCase,
    GetTeacherFormulaUseCase,
    UpdateTeacherFormulaUseCase,
    ProblemAttachmentAccessService,
    UploadProblemAttachmentUseCase,
    ListProblemAttachmentsUseCase,
    DownloadProblemAttachmentUseCase,
    DeleteProblemAttachmentUseCase,
    {
      provide: PROBLEM_REPOSITORY,
      useClass: PgProblemRepository,
    },
    {
      provide: FORMULA_REPOSITORY,
      useClass: PgFormulaRepository,
    },
    {
      provide: PROBLEM_ATTACHMENT_REPOSITORY,
      useClass: PgProblemAttachmentRepository,
    },
  ],
  exports: [PROBLEM_REPOSITORY, FORMULA_REPOSITORY],
})
export class ProblemsModule {}
