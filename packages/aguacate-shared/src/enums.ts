export const BLOCKS = ['urology', 'emergency'] as const;
export const DISCLOSURE_TIERS = ['volunteer', 'on_ask', 'on_rapport', 'never_unless_specific'] as const;
export const FACT_CATEGORIES = ['complaint', 'symptom', 'history', 'medication', 'allergy', 'family', 'social', 'lifestyle'] as const;
export const PREVALENCES = ['common', 'occasional', 'rare'] as const;
export const SEXES = ['female', 'male'] as const;
export const VERBOSITIES = ['terse', 'normal', 'verbose'] as const;
export const LEVELS = ['easy', 'medium', 'hard'] as const;
export const MODES = ['practice', 'test'] as const;
export const SESSION_STATUSES = ['started', 'finished', 'graded', 'failed'] as const;
export const END_REASONS = ['student', 'timeout', 'walkout'] as const;
export const MOODS = ['neutral', 'happy', 'tired', 'angry', 'worried', 'confused', 'curious'] as const;
export const SPEAKERS = ['student', 'patient'] as const;
export const CHANNELS = ['voice', 'text'] as const;
export const DOMAINS = ['history', 'communication', 'empathy', 'reasoning', 'global'] as const;
export const BANDS = ['fail', 'borderline', 'pass'] as const;
export const TONES = ['empathic', 'neutral', 'rushed', 'dismissive', 'premature_reassurance', 'jargon'] as const;
/** The eight axes of the skill profile on the feedback radar. */
export const PROFILE_AXES = ['opening', 'gathering', 'structure', 'rapport', 'explaining', 'emotions', 'facts', 'diagnosis'] as const;
// The team's custom ElevenLabs voices plus the built-in `sarah` and `brian` (team decision, 2026-11-28). The server maps each to its voice ID.
export const VOICES = ['ugandan_man', 'markus', 'alabama_granny', 'manus_sister', 'sarah', 'brian'] as const;
// guest: an anonymous account from a shared patient link. It is never shown in the scoreboard. admin: the rights of creator.
export const ROLES = ['student', 'creator', 'guest', 'admin'] as const;
export const EXAM_CATEGORIES = ['vitals', 'physical', 'bedside', 'lab', 'imaging'] as const;

export type Block = (typeof BLOCKS)[number];
export type DisclosureTier = (typeof DISCLOSURE_TIERS)[number];
export type FactCategory = (typeof FACT_CATEGORIES)[number];
export type Prevalence = (typeof PREVALENCES)[number];
export type Sex = (typeof SEXES)[number];
export type Verbosity = (typeof VERBOSITIES)[number];
export type Level = (typeof LEVELS)[number];
export type Mode = (typeof MODES)[number];
export type SessionStatus = (typeof SESSION_STATUSES)[number];
export type EndReason = (typeof END_REASONS)[number];
export type Mood = (typeof MOODS)[number];
export type Speaker = (typeof SPEAKERS)[number];
export type Channel = (typeof CHANNELS)[number];
export type Domain = (typeof DOMAINS)[number];
export type Band = (typeof BANDS)[number];
export type Tone = (typeof TONES)[number];
export type ProfileAxis = (typeof PROFILE_AXES)[number];
export type Voice = (typeof VOICES)[number];
export type Role = (typeof ROLES)[number];
export type ExamCategory = (typeof EXAM_CATEGORIES)[number];
