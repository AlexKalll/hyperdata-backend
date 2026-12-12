import { BadRequestException } from '@nestjs/common';

export const EVALUATION_METRICS = [
  {
    key: 'overall_quality',
    label: 'Overall quality',
    description: 'How useful and satisfactory is the answer as a whole?',
  },
  {
    key: 'correctness',
    label: 'Correctness',
    description: 'Is the answer factually accurate and logically sound?',
  },
  {
    key: 'clarity',
    label: 'Clarity',
    description: 'Is the answer clear, well organized and easy to understand?',
  },
  {
    key: 'grammar',
    label: 'Grammar',
    description: 'Are grammar, spelling and punctuation correct?',
  },
  {
    key: 'language_quality',
    label: 'Language quality',
    description:
      'Is the wording natural, fluent and appropriate for the requested language?',
  },
  {
    key: 'instruction_following',
    label: 'Instruction following',
    description:
      'Does the answer follow the requested task, format and constraints?',
  },
];

export interface EvaluationRubric {
  metrics: typeof EVALUATION_METRICS;
  scale_max: number;
}

export function createEvaluationRubric(keys: unknown): EvaluationRubric {
  if (
    !Array.isArray(keys) ||
    !keys.length ||
    new Set(keys).size !== keys.length ||
    keys.some((key) => !EVALUATION_METRICS.some((metric) => metric.key === key))
  ) {
    throw new BadRequestException(
      'Select at least one valid evaluation metric, without duplicates.',
    );
  }
  return {
    metrics: EVALUATION_METRICS.filter((metric) => keys.includes(metric.key)),
    scale_max: 5,
  };
}

// Preserve the original scale and meaning of existing evaluations.
export function evaluationRubric(
  rubric: EvaluationRubric | null,
): EvaluationRubric {
  return rubric || { metrics: [EVALUATION_METRICS[0]], scale_max: 10 };
}
