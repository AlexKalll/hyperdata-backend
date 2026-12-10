import { Module } from '@nestjs/common';
import { AuthModule } from 'src/auth/auth.module';
import { ModelEvaluationController } from './model-evaluation.controller';
import { ModelEvaluationService } from './model-evaluation.service';

@Module({
  imports: [AuthModule],
  controllers: [ModelEvaluationController],
  providers: [ModelEvaluationService],
})
export class ModelEvaluationModule {}
