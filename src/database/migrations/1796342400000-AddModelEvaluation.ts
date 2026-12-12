import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddModelEvaluation1796342400000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."task_type_task_type_enum" RENAME TO "task_type_task_type_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."task_type_task_type_enum" AS ENUM ('audio-text', 'text-audio', 'text-text', 'image-text', 'model-evaluation')`,
    );
    await queryRunner.query(
      `ALTER TABLE "task_type" ALTER COLUMN "task_type" TYPE "public"."task_type_task_type_enum" USING "task_type"::text::"public"."task_type_task_type_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."task_type_task_type_enum_old"`,
    );
    await queryRunner.query(
      `INSERT INTO "task_type" ("task_type") VALUES ('model-evaluation') ON CONFLICT ("task_type") DO NOTHING`,
    );
    await queryRunner.query(`ALTER TABLE "task" ADD "evaluation_models" jsonb`);
    await queryRunner.query(`CREATE TABLE "model_question_answers" (
      "qid" SERIAL PRIMARY KEY,
      "task_id" uuid NOT NULL REFERENCES "task"("id") ON DELETE CASCADE,
      "question_id" varchar(200) NOT NULL,
      "question" text NOT NULL,
      "answers" jsonb NOT NULL CHECK (jsonb_typeof("answers") = 'object'),
      "created_at" timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "UQ_evaluation_task_question" UNIQUE ("task_id", "question_id")
    )`);
    await queryRunner.query(`CREATE TABLE "model_reviews" (
      "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      "qid" integer NOT NULL REFERENCES "model_question_answers"("qid") ON DELETE CASCADE,
      "reviewer_id" uuid NOT NULL REFERENCES "users"("id"),
      "ratings" jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof("ratings") = 'object'),
      "presentation" jsonb NOT NULL DEFAULT '[]',
      "version" integer NOT NULL DEFAULT 0,
      "status" varchar NOT NULL DEFAULT 'draft' CHECK ("status" IN ('draft', 'submitted')),
      "submitted_at" timestamp,
      "created_at" timestamp NOT NULL DEFAULT now(),
      "updated_at" timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "UQ_evaluation_question_reviewer" UNIQUE ("qid", "reviewer_id")
    )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_evaluation_reviewer" ON "model_reviews" ("reviewer_id", "qid")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tasks = await queryRunner.query(
      `SELECT 1 FROM "task" t JOIN "task_type" tt ON tt.id = t.task_type_id WHERE tt.task_type = 'model-evaluation' LIMIT 1`,
    );
    if (tasks.length)
      throw new Error(
        'Model evaluation tasks exist; rollback would remove their data',
      );
    await queryRunner.query(`DROP TABLE "model_reviews"`);
    await queryRunner.query(`DROP TABLE "model_question_answers"`);
    await queryRunner.query(
      `ALTER TABLE "task" DROP COLUMN "evaluation_models"`,
    );
    await queryRunner.query(
      `DELETE FROM "task_type" WHERE "task_type" = 'model-evaluation'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."task_type_task_type_enum" RENAME TO "task_type_task_type_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."task_type_task_type_enum" AS ENUM ('audio-text', 'text-audio', 'text-text', 'image-text')`,
    );
    await queryRunner.query(
      `ALTER TABLE "task_type" ALTER COLUMN "task_type" TYPE "public"."task_type_task_type_enum" USING "task_type"::text::"public"."task_type_task_type_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."task_type_task_type_enum_old"`,
    );
  }
}
