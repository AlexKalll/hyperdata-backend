import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from 'src/auth/entities/User.entity';
import { ModelQuestionAnswer } from './ModelQuestionAnswer.entity';

@Entity('model_reviews')
@Index(['qid', 'reviewer_id'], { unique: true })
export class ModelReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  qid: number;

  @ManyToOne(() => ModelQuestionAnswer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'qid' })
  question: ModelQuestionAnswer;

  @Column('uuid')
  reviewer_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewer_id' })
  reviewer: User;

  @Column({ type: 'jsonb', default: {} })
  ratings: Record<string, Record<string, number> | number>;

  // Private per-opening tokens prevent model keys/order leaking to reviewers.
  @Column({ type: 'jsonb', default: [] })
  presentation: { token: string; key: string }[];

  @Column({ default: 0 })
  version: number;

  @Column({ type: 'varchar', default: 'draft' })
  status: 'draft' | 'submitted';

  @Column({ type: 'timestamp', nullable: true })
  submitted_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
