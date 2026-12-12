import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Request,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { User } from 'src/auth/entities/User.entity';
import { JwtAuthGuard } from 'src/auth/guard/jwt-auth.guard';
import { ModelEvaluationService } from './model-evaluation.service';
import { EVALUATION_METRICS } from './evaluation-rubric';

@ApiTags('Model evaluation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('model-evaluation')
export class ModelEvaluationController {
  constructor(private readonly evaluation: ModelEvaluationService) {}

  @Get('metrics')
  metrics() {
    return EVALUATION_METRICS;
  }

  @Get('assigned')
  assigned(
    @Request() req: { user: User },
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  ) {
    if (page < 1 || page > 1000000)
      throw new BadRequestException('Invalid page.');
    return this.evaluation.assigned(req.user, page);
  }

  @Post('tasks/:taskId/import')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 20 * 1024 * 1024, files: 1 },
    }),
  )
  import(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Request() req: { user: User },
    @UploadedFile() file: Express.Multer.File,
    @Query('preview') preview?: string,
  ) {
    if (preview !== undefined && preview !== 'true' && preview !== 'false')
      throw new BadRequestException('Invalid preview flag.');
    return this.evaluation.import(taskId, req.user, file, preview === 'true');
  }

  @Get('tasks/:taskId/questions')
  questions(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Request() req: { user: User },
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  ) {
    if (page < 1 || page > 1000000)
      throw new BadRequestException('Invalid page.');
    return this.evaluation.questions(taskId, req.user, page);
  }

  @Post('tasks/:taskId/questions/:qid/open')
  open(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('qid', ParseIntPipe) qid: number,
    @Request() req: { user: User },
  ) {
    return this.evaluation.open(taskId, qid, req.user);
  }

  @Put('tasks/:taskId/questions/:qid/review')
  save(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('qid', ParseIntPipe) qid: number,
    @Request() req: { user: User },
    @Body() body: unknown,
  ) {
    return this.evaluation.save(taskId, qid, req.user, body);
  }

  @Get('tasks/:taskId/results')
  results(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Request() req: { user: User },
  ) {
    return this.evaluation.results(taskId, req.user);
  }

  @Get('tasks/:taskId/submissions')
  submissions(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Request() req: { user: User },
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  ) {
    if (page < 1 || page > 1000000)
      throw new BadRequestException('Invalid page.');
    return this.evaluation.submissions(taskId, req.user, page);
  }

  @Get('tasks/:taskId/submissions/:qid/:evaluatorId')
  submission(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('qid', ParseIntPipe) qid: number,
    @Param('evaluatorId', ParseUUIDPipe) evaluatorId: string,
    @Request() req: { user: User },
  ) {
    return this.evaluation.submission(taskId, qid, evaluatorId, req.user);
  }

  @Get('tasks/:taskId/export')
  async export(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Request() req: { user: User },
    @Res() res: Response,
    @Query('format') format: string = 'xlsx',
  ) {
    if (format !== 'xlsx' && format !== 'csv')
      throw new BadRequestException('Use xlsx or csv as the export format.');
    const file = await this.evaluation.export(taskId, req.user, format);
    res.type(
      format === 'csv'
        ? 'text/csv; charset=utf-8'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.attachment(`evaluation-${taskId}.${format}`);
    res.send(file);
  }
}
