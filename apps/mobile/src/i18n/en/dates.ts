/** Date planner messages that come from the api layer or a push tap (T-085). */
export const dates = {
  'dates.error.availabilityDateLimit':
    'You can choose at most 10 different evenings a day. Try again tomorrow.',
  'dates.push.fallbackName': 'Your match',
  'dates.error.availabilityLimit': 'You can change your evenings 3 times a day. Try again tomorrow.',
  'dates.error.dateNotInOverlap': 'That evening is no longer free for both of you. Pick another one.',
  'dates.error.planNotOpen': 'This plan changed in the meantime. Here is the latest.',
  'dates.error.onlyOtherCanAnswer': 'Only the other person can answer this plan.',
  'dates.error.conversationClosed': 'This chat is closed, so a date cannot be planned here.',
  'dates.cancelReason.somethingCameUp': 'Something came up',
  'dates.cancelReason.reschedule': 'Can we pick another day?',
  'dates.cancelReason.notFeelingIt': 'I am not feeling it',
} as const;
