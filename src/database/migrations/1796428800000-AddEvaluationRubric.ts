import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEvaluationRubric1796428800000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "task" ADD "evaluation_rubric" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tasks = await queryRunner.query(
      `SELECT 1 FROM "task" WHERE "evaluation_rubric" IS NOT NULL LIMIT 1`,
    );
    if (tasks.length)
      throw new Error(
        'Evaluation rubrics exist; rollback would remove their meaning',
      );
    await queryRunner.query(
      `ALTER TABLE "task" DROP COLUMN "evaluation_rubric"`,
    );
  }
}
