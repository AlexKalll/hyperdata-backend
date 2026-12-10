import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Task } from 'src/project/entities/Task.entity';

@Entity('model_question_answers')
@Index(['task_id', 'question_id'], { unique: true })
export class ModelQuestionAnswer {
  @PrimaryGeneratedColumn()
  qid: number;

  @Column('uuid')
  task_id: string;

  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task: Task;

  @Column({ type: 'varchar', length: 200 })
  question_id: string;

  @Column('text')
  question: string;

  @Column('jsonb')
  answers: Record<string, string>;

  @CreateDateColumn()
  created_at: Date;
}
