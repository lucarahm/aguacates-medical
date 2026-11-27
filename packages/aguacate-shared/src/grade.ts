import { z } from 'zod';

export const DOMAINS = ['history', 'communication', 'empathy', 'reasoning', 'global'] as const;

export const DomainSchema = z.enum(DOMAINS);

export type Domain = z.infer<typeof DomainSchema>;

export const BandSchema = z.enum(['fail', 'borderline', 'pass']);

export type Band = z.infer<typeof BandSchema>;

/** Default cut-offs until the medical reviewer confirms them. */
export const bandForScore = (score: number): Band => {
  if (score <= 4) {
    return 'fail';
  }
  if (score <= 6) {
    return 'borderline';
  }
  return 'pass';
};

export const EvidenceSchema = z.object({
  at: z.number().int().nonnegative(),
  quote: z.string(),
  note: z.string(),
});

export type Evidence = z.infer<typeof EvidenceSchema>;

export const DomainScoreSchema = z.object({
  domain: DomainSchema,
  score: z.number().min(0).max(10),
  summary: z.string(),
  evidence: z.array(EvidenceSchema),
});

export type DomainScore = z.infer<typeof DomainScoreSchema>;

export const FactCoverageSchema = z.object({
  factId: z.string(),
  elicited: z.boolean(),
  at: z.number().int().nonnegative().nullable(),
});

export type FactCoverage = z.infer<typeof FactCoverageSchema>;

export const ConsistencyFlagSchema = z.object({
  at: z.number().int().nonnegative(),
  quote: z.string(),
  contradicts: z.string(),
});

export type ConsistencyFlag = z.infer<typeof ConsistencyFlagSchema>;

/** Full grader output. Admin only: the student view maps scores to bands. */
export const GradeReportSchema = z.object({
  sessionId: z.string(),
  domains: z.array(DomainScoreSchema),
  facts: z.array(FactCoverageSchema),
  consistency: z.array(ConsistencyFlagSchema),
  missedRedFlags: z.array(z.string()),
});

export type GradeReport = z.infer<typeof GradeReportSchema>;

export const StudentDomainResultSchema = DomainScoreSchema.omit({ score: true }).extend({ band: BandSchema });

/** What the student sees: bands, never numeric scores. */
export const StudentFeedbackSchema = GradeReportSchema.omit({ domains: true }).extend({
  domains: z.array(StudentDomainResultSchema),
});

export type StudentFeedback = z.infer<typeof StudentFeedbackSchema>;
