import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomInt, randomUUID } from 'crypto';
import { DataSource, EntityManager, In } from 'typeorm';
import * as XLSX from 'xlsx';
import { Role } from 'src/auth/decorators/roles.enum';
import { User } from 'src/auth/entities/User.entity';
import { Task } from 'src/project/entities/Task.entity';
import { UserTask } from 'src/project/entities/UserTask.entity';
import { ModelQuestionAnswer } from './entities/ModelQuestionAnswer.entity';
import { ModelReview } from './entities/ModelReview.entity';
import { parseEvaluationImport } from './evaluation-import';
import { evaluationRubric, EvaluationRubric } from './evaluation-rubric';

interface Coverage {
  questions: number;
  reviewed_questions: number;
  independently_reviewed_questions: number;
  submitted_reviews: number;
}
interface ModelScore {
  key: string;
  metric: string;
  rating_count: number;
  total_score: number;
  average_score: number;
}
interface ExportScore {
  question_id: string;
  question: string;
  reviewer_id: string;
  key: string;
  metric: string;
  answer: string;
  score: number;
  submitted_at: Date;
}
export interface Evaluator {
  id: string;
  first_name: string | null;
  last_name: string | null;
  active: boolean;
}

@Injectable()
export class ModelEvaluationService {
  constructor(private readonly dataSource: DataSource) {}

  async assigned(user: User, page: number) {
    if (
      ![String(Role.CONTRIBUTOR), String(Role.REVIEWER)].includes(
        user.role.name,
      )
    )
      throw new ForbiddenException(
        'A contributor or reviewer account is required.',
      );
    const [result, total] = await this.dataSource.manager.findAndCount(Task, {
      where: {
        taskType: { task_type: 'model-evaluation' },
        is_closed: false,
        is_archived: false,
        userToTasks: {
          user_id: user.id,
          role:
            user.role.name === String(Role.CONTRIBUTOR)
              ? 'Contributor'
              : 'Reviewer',
          status: 'Active',
          is_flagged: false,
        },
      },
      select: { id: true, name: true, created_date: true },
      order: { created_date: 'DESC', id: 'ASC' },
      skip: (page - 1) * 20,
      take: 20,
    });
    return { result, total, page, totalPages: Math.ceil(total / 20) };
  }

  private async task(
    manager: EntityManager,
    id: string,
    user: User,
    mode: 'manage' | 'review',
    write = false,
  ) {
    const query = manager
      .createQueryBuilder(Task, 'task')
      .addSelect('task.evaluation_models')
      .innerJoinAndSelect('task.taskType', 'type')
      .where('task.id = :id', { id });
    if (write || mode === 'review') {
      query.setLock(
        write ? 'pessimistic_write' : 'pessimistic_read',
        undefined,
        ['task'],
      );
    }
    const task = await query.getOne();
    if (!task || task.taskType.task_type !== 'model-evaluation')
      throw new NotFoundException('Evaluation task not found.');
    if (mode === 'manage') {
      if (
        user.role.name !== String(Role.ADMIN) &&
        (user.role.name !== String(Role.PROJECT_MANAGER) ||
          task.created_by !== user.id)
      ) {
        throw new ForbiddenException(
          'Only the task creator or an admin can manage this evaluation.',
        );
      }
    } else {
      const member = await manager.findOne(UserTask, {
        where: {
          task_id: id,
          user_id: user.id,
          role:
            user.role.name === String(Role.CONTRIBUTOR)
              ? 'Contributor'
              : 'Reviewer',
          status: 'Active',
          is_flagged: false,
        },
      });
      if (
        ![String(Role.REVIEWER), String(Role.CONTRIBUTOR)].includes(
          user.role.name,
        ) ||
        !member
      )
        throw new ForbiddenException(
          'An active contributor or reviewer membership is required.',
        );
      if (task.is_closed || task.is_archived)
        throw new ForbiddenException('This task is closed.');
    }
    return task;
  }

  async import(
    taskId: string,
    user: User,
    file: Express.Multer.File,
    preview: boolean,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const task = await this.task(manager, taskId, user, 'manage', true);
      if (task.is_closed || task.is_archived)
        throw new BadRequestException('Reopen the task before importing.');
      const input = parseEvaluationImport(file);
      const models =
        task.evaluation_models ||
        Object.fromEntries(
          input.models.map((name, index) => [`m${index + 1}`, name]),
        );
      if (
        Object.keys(models).length !== input.models.length ||
        input.models.some((name) => !Object.values(models).includes(name))
      ) {
        throw new BadRequestException(
          'Use the same model names/versions as the first import. Start a new task to compare different models.',
        );
      }
      const keys = input.models.map((name) =>
        Object.keys(models).find((key) => models[key] === name)!,
      );
      const existing = await manager.find(ModelQuestionAnswer, {
        where: {
          task_id: taskId,
          question_id: In(input.questions.map((q) => q.question_id)),
        },
      });
      const byId = new Map(existing.map((q) => [q.question_id, q]));
      const additions: Partial<ModelQuestionAnswer>[] = [];
      for (const row of input.questions) {
        const answers = Object.fromEntries(
          keys.map((key, i) => [key, row.values[i]]),
        );
        const old = byId.get(row.question_id);
        if (old) {
          if (
            old.question !== row.question ||
            keys.some((key) => old.answers[key] !== answers[key])
          ) {
            throw new ConflictException(
              `Question ${row.question_id} already exists with different content. Imported questions and answers are immutable.`,
            );
          }
        } else
          additions.push({
            task_id: taskId,
            question_id: row.question_id,
            question: row.question,
            answers,
          });
      }
      if (!preview) {
        await manager.update(Task, taskId, {
          evaluation_models: models,
          distribution_started: true,
        });
        // Bound query parameter counts for large files.
        for (let i = 0; i < additions.length; i += 250)
          await manager.insert(
            ModelQuestionAnswer,
            additions.slice(i, i + 250),
          );
      }
      return {
        models: input.models,
        rows: input.questions.length,
        added: additions.length,
        skipped: existing.length,
        preview,
        sample: input.questions.slice(0, 3).map((row) => ({
          question_id: row.question_id,
          question: row.question,
          answers: row.values,
        })),
      };
    });
  }

  async questions(taskId: string, user: User, page: number) {
    return this.dataSource.transaction(async (manager) => {
      const task = await this.task(manager, taskId, user, 'review');
      const [result, total] = await manager
        .createQueryBuilder(ModelQuestionAnswer, 'q')
        .select(['q.qid', 'q.question_id', 'q.question'])
        .where('q.task_id = :taskId', { taskId })
        .orderBy('q.qid', 'ASC')
        .skip((page - 1) * 20)
        .take(20)
        .getManyAndCount();
      const reviews = result.length
        ? await manager.find(ModelReview, {
            where: { reviewer_id: user.id, qid: In(result.map((q) => q.qid)) },
            select: { qid: true, status: true },
          })
        : [];
      const submitted = await manager
        .createQueryBuilder(ModelReview, 'r')
        .innerJoin('r.question', 'q')
        .where(
          'q.task_id = :taskId AND r.reviewer_id = :reviewer AND r.status = :status',
          { taskId, reviewer: user.id, status: 'submitted' },
        )
        .getCount();
      return {
        name: task.name,
        rubric: evaluationRubric(task.evaluation_rubric),
        result: result.map((q) => ({
          ...q,
          status: reviews.find((r) => r.qid === q.qid)?.status || 'not_started',
        })),
        total,
        submitted,
        page,
        totalPages: Math.ceil(total / 20),
      };
    });
  }

  private presentation(
    review: ModelReview,
    question: ModelQuestionAnswer,
    rubric: EvaluationRubric,
  ) {
    return {
      qid: question.qid,
      question: question.question,
      question_id: question.question_id,
      version: review.version,
      status: review.status,
      rubric,
      answers: review.presentation.map(({ token, key }, i) => ({
        id: token,
        label: `Answer ${i + 1}`,
        text: question.answers[key],
        ratings:
          typeof review.ratings[key] === 'number'
            ? { overall_quality: review.ratings[key] }
            : review.ratings[key] || {},
      })),
    };
  }

  async open(taskId: string, qid: number, user: User) {
    return this.dataSource.transaction(async (manager) => {
      const task = await this.task(manager, taskId, user, 'review');
      // Serialize initial creation for this question; unique(qid, reviewer_id) is a second guard.
      const question = await manager.findOne(ModelQuestionAnswer, {
        where: { qid, task_id: taskId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!question) throw new NotFoundException('Question not found.');
      let review = await manager.findOne(ModelReview, {
        where: { qid, reviewer_id: user.id },
      });
      if (!review)
        review = manager.create(ModelReview, {
          qid,
          reviewer_id: user.id,
          ratings: {},
          presentation: [],
          version: 0,
          status: 'draft',
        });
      if (review.status !== 'submitted') {
        const keys = Object.keys(question.answers);
        for (let i = keys.length - 1; i > 0; i--) {
          const j = randomInt(i + 1);
          [keys[i], keys[j]] = [keys[j], keys[i]];
        }
        review.presentation = keys.map((key) => ({ key, token: randomUUID() }));
        review.version++;
        review = await manager.save(ModelReview, review);
      }
      return this.presentation(
        review,
        question,
        evaluationRubric(task.evaluation_rubric),
      );
    });
  }

  async save(taskId: string, qid: number, user: User, body: unknown) {
    if (!body || typeof body !== 'object')
      throw new BadRequestException('Invalid review.');
    const { version, ratings, submit } = body as {
      version: number;
      ratings: Record<string, unknown>;
      submit: boolean;
    };
    if (
      !Number.isInteger(version) ||
      version < 1 ||
      typeof submit !== 'boolean' ||
      !ratings ||
      typeof ratings !== 'object' ||
      Array.isArray(ratings)
    ) {
      throw new BadRequestException(
        'Send a review version, ratings object and submit flag.',
      );
    }
    return this.dataSource.transaction(async (manager) => {
      const task = await this.task(manager, taskId, user, 'review');
      const rubric = evaluationRubric(task.evaluation_rubric);
      const question = await manager.findOneBy(ModelQuestionAnswer, {
        qid,
        task_id: taskId,
      });
      if (!question) throw new NotFoundException('Question not found.');
      const review = await manager.findOne(ModelReview, {
        where: { qid, reviewer_id: user.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!review)
        throw new ConflictException('Open the question before rating.');
      const tokens = new Map(
        review.presentation.map((item) => [item.token, item.key]),
      );
      const next: ModelReview['ratings'] = {};
      for (const [token, value] of Object.entries(ratings)) {
        const key = tokens.get(token);
        if (!key)
          throw new ConflictException(
            'This question was reopened. Reload it before saving.',
          );
        const scores =
          !task.evaluation_rubric && typeof value === 'number'
            ? { overall_quality: value }
            : value;
        if (!scores || typeof scores !== 'object' || Array.isArray(scores))
          throw new BadRequestException(
            'Each answer needs an object of metric scores.',
          );
        const validated: Record<string, number> = {};
        for (const [metric, score] of Object.entries(scores)) {
          if (
            !rubric.metrics.some((item) => item.key === metric) ||
            typeof score !== 'number' ||
            !Number.isInteger(score) ||
            score < 1 ||
            score > rubric.scale_max
          )
            throw new BadRequestException(
              `Use selected metrics and whole-number scores from 1 to ${rubric.scale_max}.`,
            );
          validated[metric] = score;
        }
        next[key] =
          !task.evaluation_rubric && validated.overall_quality !== undefined
            ? validated.overall_quality
            : validated;
      }
      if (
        submit &&
        (Object.keys(next).length !== Object.keys(question.answers).length ||
          Object.values(next).some(
            (scores) =>
              typeof scores !== 'number' &&
              rubric.metrics.some((metric) => scores[metric.key] === undefined),
          ))
      )
        throw new BadRequestException(
          'Rate every selected metric for every answer before submitting.',
        );
      if (review.status === 'submitted') {
        if (
          submit &&
          Object.keys(next).every((key) => {
            const stored = review.ratings[key];
            const scores = next[key];
            return typeof scores === 'number'
              ? scores === stored
              : typeof stored === 'object' &&
                  rubric.metrics.every(
                    (metric) => scores[metric.key] === stored[metric.key],
                  );
          })
        )
          return this.presentation(review, question, rubric);
        throw new ConflictException('Submitted reviews are final.');
      }
      if (review.version !== version)
        throw new ConflictException(
          'This question changed in another tab. Reload it before saving.',
        );
      review.ratings = next;
      review.version++;
      if (submit) {
        review.status = 'submitted';
        review.submitted_at = new Date();
      }
      await manager.save(ModelReview, review);
      return this.presentation(review, question, rubric);
    });
  }

  private evaluators(manager: EntityManager, taskId: string) {
    // Keep former evaluators with final submissions visible in the history.
    return manager.query<Evaluator[]>(
      `SELECT u.id, u.first_name, u.last_name,
        (u.is_active AND EXISTS (
          SELECT 1 FROM user_task membership JOIN role ON role.id=u.role_id
          WHERE membership.task_id=$1 AND membership.user_id=u.id
          AND membership.role IN ('Reviewer','Contributor') AND membership.role::text=role.name
          AND membership.status='Active' AND NOT membership.is_flagged
        )) AS active
       FROM users u WHERE
        (u.is_active AND EXISTS (
          SELECT 1 FROM user_task membership JOIN role ON role.id=u.role_id
          WHERE membership.task_id=$1 AND membership.user_id=u.id
          AND membership.role IN ('Reviewer','Contributor') AND membership.role::text=role.name
          AND membership.status='Active' AND NOT membership.is_flagged
        )) OR EXISTS (
          SELECT 1 FROM model_reviews review JOIN model_question_answers question ON question.qid=review.qid
          WHERE question.task_id=$1 AND review.reviewer_id=u.id AND review.status='submitted'
        ) ORDER BY u.created_date, u.id`,
      [taskId],
    );
  }

  async submissions(taskId: string, user: User, page: number) {
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      await this.task(manager, taskId, user, 'manage');
      const evaluators = await this.evaluators(manager, taskId);
      const total = await manager.count(ModelQuestionAnswer, {
        where: { task_id: taskId },
      });
      // Only previews and final statuses are needed for the matrix.
      const questions = await manager.query<
        { qid: number; question_id: string; question: string }[]
      >(
        `SELECT qid, question_id, left(question,160) AS question
         FROM model_question_answers WHERE task_id=$1 ORDER BY qid LIMIT 20 OFFSET $2`,
        [taskId, (page - 1) * 20],
      );
      const reviews = questions.length
        ? await manager.find(ModelReview, {
            where: {
              qid: In(questions.map((question) => question.qid)),
              status: 'submitted',
            },
            select: { qid: true, reviewer_id: true },
          })
        : [];
      return {
        evaluators,
        result: questions.map((question) => ({
          ...question,
          submitted_evaluator_ids: reviews
            .filter((review) => review.qid === question.qid)
            .map((review) => review.reviewer_id),
        })),
        total,
        page,
        totalPages: Math.ceil(total / 20),
      };
    });
  }

  async submission(
    taskId: string,
    qid: number,
    evaluatorId: string,
    user: User,
  ) {
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const task = await this.task(manager, taskId, user, 'manage');
      const evaluator = (await this.evaluators(manager, taskId)).find(
        (item) => item.id === evaluatorId,
      );
      if (!evaluator) throw new NotFoundException('Evaluator not found.');
      const question = await manager.findOneBy(ModelQuestionAnswer, {
        qid,
        task_id: taskId,
      });
      if (!question) throw new NotFoundException('Question not found.');
      const review = await manager.findOneBy(ModelReview, {
        qid,
        reviewer_id: evaluatorId,
        status: 'submitted',
      });
      return {
        qid,
        question_id: question.question_id,
        question: question.question,
        evaluator,
        rubric: evaluationRubric(task.evaluation_rubric),
        status: review ? 'submitted' : 'pending',
        submitted_at: review?.submitted_at || null,
        answers: Object.entries(task.evaluation_models || {}).map(
          ([key, model]) => ({
            model,
            text: question.answers[key],
            ratings: review
              ? typeof review.ratings[key] === 'number'
                ? { overall_quality: review.ratings[key] }
                : review.ratings[key] || {}
              : null,
          }),
        ),
      };
    });
  }

  async results(taskId: string, user: User) {
    // All counts and model aggregates describe the same committed snapshot.
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const task = await this.task(manager, taskId, user, 'manage');
      const rubric = evaluationRubric(task.evaluation_rubric);
      const counts = await manager.query<Coverage[]>(
        `SELECT count(*)::int AS questions,
        count(*) FILTER (WHERE n > 0)::int AS reviewed_questions,
        count(*) FILTER (WHERE n >= 2)::int AS independently_reviewed_questions,
        coalesce(sum(n),0)::int AS submitted_reviews
        FROM (SELECT q.qid, count(r.id) AS n FROM model_question_answers q
        LEFT JOIN model_reviews r ON r.qid=q.qid AND r.status='submitted'
        WHERE q.task_id=$1 GROUP BY q.qid) coverage`,
        [taskId],
      );
      const reviewers = await manager.count(UserTask, {
        where: (['Reviewer', 'Contributor'] as const).map((role) => ({
          task_id: taskId,
          role,
          status: 'Active',
          is_flagged: false,
          user: { is_active: true, role: { name: role } },
        })),
      });
      const scores = await manager.query<ModelScore[]>(
        `SELECT a.key, s.key AS metric, count(*)::int AS rating_count, sum(s.value::int)::int AS total_score,
        round(avg(s.value::numeric), 2)::float AS average_score
        FROM model_reviews r JOIN model_question_answers q ON q.qid=r.qid
        CROSS JOIN LATERAL jsonb_each(r.ratings) a
        CROSS JOIN LATERAL jsonb_each_text(CASE WHEN jsonb_typeof(a.value)='object' THEN a.value ELSE jsonb_build_object('overall_quality', a.value) END) s
        WHERE q.task_id=$1 AND r.status='submitted' GROUP BY a.key, s.key`,
        [taskId],
      );
      const distribution = await manager.query<
        { key: string; metric: string; score: number; count: number }[]
      >(
        `SELECT a.key, s.key AS metric, s.value::int AS score, count(*)::int AS count
        FROM model_reviews r JOIN model_question_answers q ON q.qid=r.qid
        CROSS JOIN LATERAL jsonb_each(r.ratings) a
        CROSS JOIN LATERAL jsonb_each_text(CASE WHEN jsonb_typeof(a.value)='object' THEN a.value ELSE jsonb_build_object('overall_quality', a.value) END) s
        WHERE q.task_id=$1 AND r.status='submitted' GROUP BY a.key, s.key, s.value`,
        [taskId],
      );
      return {
        ...counts[0],
        rubric,
        active_evaluators: reviewers,
        expected_reviews: counts[0].questions * reviewers,
        models: Object.entries(task.evaluation_models || {}).map(
          ([key, name]) => ({
            name,
            metrics: rubric.metrics.map((metric) => ({
              ...metric,
              rating_count:
                scores.find((s) => s.key === key && s.metric === metric.key)
                  ?.rating_count || 0,
              total_score:
                scores.find((s) => s.key === key && s.metric === metric.key)
                  ?.total_score || 0,
              average_score:
                scores.find((s) => s.key === key && s.metric === metric.key)
                  ?.average_score ?? null,
              distribution: Array.from(
                { length: rubric.scale_max },
                (_, i) => ({
                  score: i + 1,
                  count:
                    distribution.find(
                      (s) =>
                        s.key === key &&
                        s.metric === metric.key &&
                        s.score === i + 1,
                    )?.count || 0,
                }),
              ),
            })),
          }),
        ),
      };
    });
  }

  async export(taskId: string, user: User, format: 'xlsx' | 'csv' = 'xlsx') {
    return this.dataSource.transaction(async (manager) => {
      const task = await this.task(manager, taskId, user, 'manage');
      // Bound detailed exports for the initial pilot endpoint.
      const rows = await manager.query<ExportScore[]>(
        `SELECT q.question_id, q.question, r.reviewer_id, a.key, s.key AS metric,
        q.answers->>a.key AS answer, s.value::int AS score, r.submitted_at
        FROM model_reviews r JOIN model_question_answers q ON q.qid=r.qid
        CROSS JOIN LATERAL jsonb_each(r.ratings) a
        CROSS JOIN LATERAL jsonb_each_text(CASE WHEN jsonb_typeof(a.value)='object' THEN a.value ELSE jsonb_build_object('overall_quality', a.value) END) s
        WHERE q.task_id=$1 AND r.status='submitted' ORDER BY q.qid, r.reviewer_id, a.key, s.key LIMIT 50001`,
        [taskId],
      );
      if (rows.length > 50000)
        throw new BadRequestException(
          'This export exceeds 50,000 scores. Export pagination is required for larger tasks.',
        );
      const rubric = evaluationRubric(task.evaluation_rubric);
      const values = rows.map(({ key, metric, ...row }) => ({
        ...row,
        model: task.evaluation_models?.[key] || key,
        metric:
          rubric.metrics.find((item) => item.key === metric)?.label || metric,
        scale_max: rubric.scale_max,
      }));
      const header = [
        'question_id',
        'question',
        'reviewer_id',
        'model',
        'answer',
        'metric',
        'score',
        'scale_max',
        'submitted_at',
      ] as const;
      if (format === 'csv') {
        const escape = (value: string | number | Date | null | undefined) =>
          `"${String(value instanceof Date ? value.toISOString() : (value ?? '')).replace(/"/g, '""')}"`;
        const lines = [
          header.map(escape).join(','),
          ...values.map((row) =>
            header.map((key) => escape(row[key])).join(','),
          ),
        ];
        return Buffer.from('\ufeff' + lines.join('\r\n'), 'utf8');
      }
      if (
        values.some(
          (row) => row.question.length > 32767 || row.answer.length > 32767,
        )
      )
        throw new BadRequestException(
          'Some text exceeds Excel’s cell capacity. Export CSV to preserve the full text.',
        );
      const sheet = XLSX.utils.json_to_sheet(values, { header: [...header] });
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, 'Ratings');
      return XLSX.write(workbook, {
        type: 'buffer',
        bookType: 'xlsx',
      }) as Buffer;
    });
  }
}
