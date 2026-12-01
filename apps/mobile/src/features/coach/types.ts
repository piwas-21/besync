export type CoachLocale = 'en' | 'nl';

export type KindnessReason = 'insult' | 'dismissive' | 'pressure';

export interface KindnessResult {
  readonly nudge: boolean;
  readonly reason?: KindnessReason;
}
