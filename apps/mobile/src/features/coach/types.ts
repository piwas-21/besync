export type CoachLocale = 'en' | 'nl';

export type PromptTipKind = 'empty' | 'generic' | 'short' | 'good' | 'long';

export interface PromptTip {
  readonly kind: PromptTipKind;
  readonly messageKey: string;
}

export type KindnessReason = 'insult' | 'dismissive' | 'pressure';

export interface KindnessResult {
  readonly nudge: boolean;
  readonly reason?: KindnessReason;
}
