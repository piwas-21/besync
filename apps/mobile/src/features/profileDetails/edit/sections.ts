/** The sections of the details edit screen, in order (T-160). */
export const DETAILS_SECTIONS = ['basics', 'lifestyle', 'family', 'about'] as const;
export type DetailsSectionKey = (typeof DETAILS_SECTIONS)[number];
