/**
 * The help articles as data, plus the on-device search over them. Nothing typed leaves the phone.
 */

import { t, type TranslationKey } from '../../i18n';
import type { IconName } from '../../design';

export type HelpRoute = 'Verification' | 'BlockedUsers' | 'Privacy' | 'Terms' | 'Settings';
export type HelpActionTarget = HelpRoute | 'updates';

export interface HelpAction {
  label: TranslationKey;
  target: HelpActionTarget;
  icon?: IconName;
}

export interface HelpTopic {
  id: string;
  icon: IconName;
  title: TranslationKey;
  subtitle: TranslationKey;
  body: readonly TranslationKey[];
  actions: readonly HelpAction[];
}

export const HELP_TOPICS: readonly HelpTopic[] = [
  {
    id: 'safety',
    icon: 'safety',
    title: 'help.safety.title',
    subtitle: 'help.safety.subtitle',
    body: ['help.safety.verify', 'help.safety.blockReport', 'help.safety.checkin'],
    actions: [],
  },
  {
    id: 'verification',
    icon: 'checkCircle',
    title: 'help.verification.title',
    subtitle: 'help.verification.subtitle',
    body: [
      'help.verification.email',
      'help.verification.phone',
      'help.verification.selfie',
      'help.verification.note',
    ],
    actions: [{ label: 'help.verification.cta', target: 'Verification', icon: 'safety' }],
  },
  {
    id: 'reporting',
    icon: 'flag',
    title: 'help.reports.title',
    subtitle: 'help.reports.subtitle',
    body: ['help.reports.block', 'help.reports.report', 'help.reports.noPromise'],
    actions: [
      { label: 'help.reports.updates', target: 'updates', icon: 'inbox' },
      { label: 'help.reports.cta', target: 'BlockedUsers', icon: 'blockUser' },
    ],
  },
  {
    id: 'checkin',
    icon: 'clock',
    title: 'help.checkin.title',
    subtitle: 'help.checkin.subtitle',
    body: ['help.checkin.define', 'help.checkin.what', 'help.checkin.private', 'help.checkin.share'],
    actions: [],
  },
  {
    id: 'tips',
    icon: 'location',
    title: 'help.tips.title',
    subtitle: 'help.tips.subtitle',
    body: [
      'help.tips.public',
      'help.tips.friend',
      'help.tips.transport',
      'help.tips.sober',
      'help.tips.leave',
      'help.tips.call',
    ],
    actions: [],
  },
  {
    id: 'privacy',
    icon: 'lock',
    title: 'help.privacy.title',
    subtitle: 'help.privacy.subtitle',
    body: ['help.privacy.body'],
    actions: [
      { label: 'help.privacy.settings', target: 'Settings', icon: 'settings' },
      { label: 'help.privacy.policy', target: 'Privacy' },
      { label: 'help.privacy.terms', target: 'Terms' },
    ],
  },
];

/** The four articles shown first; the rest sit under "More topics". */
export const POPULAR_TOPIC_IDS: readonly string[] = ['safety', 'verification', 'reporting', 'checkin'];

/** Lower case, no accents, so "Meldingen" and "meldingén" both match "meldingen". */
function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function haystack(topic: HelpTopic): string {
  return normalize([topic.title, topic.subtitle, ...topic.body].map((key) => t(key)).join(' '));
}

/** Topics whose title, subtitle or body contain every word of the query, in the app language. */
export function searchTopics(query: string, topics: readonly HelpTopic[] = HELP_TOPICS): HelpTopic[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...topics];
  return topics.filter((topic) => {
    const text = haystack(topic);
    return words.every((word) => text.includes(word));
  });
}
