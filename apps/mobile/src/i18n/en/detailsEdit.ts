/** Profile details v1 (T-115): strings of the edit screens, consent step and onboarding steps. Option labels live in profileOptions. */
export const detailsEdit = {
  'detailsEdit.loading': 'Loading your details',
  'detailsEdit.retry': 'Try again',
  'detailsEdit.saveInvalid': 'Some details could not be saved. Check them and try again.',
  'detailsEdit.saveInvalidFields': 'These details could not be saved: {fields}. Check them and try again.',
  'detailsEdit.close': 'Close',
  'detailsEdit.counter': '{count} of {max}',

  'detailsEdit.job.placeholder': 'What do you do?',

  'detailsEdit.clear': 'Clear',
  'detailsEdit.clear.a11y': 'Clear {field}',
  'detailsEdit.limit.reached': 'That is the most you can pick ({max}). Remove one to choose another.',
  'detailsEdit.limit.disabledHint': 'Limit reached. Remove another choice first.',

  'detailsEdit.interests.hint': 'Pick up to {max} things you love.',
  'detailsEdit.lookingFor.hint': 'Pick up to {max} qualities you value in a partner.',
  'detailsEdit.values.hint': 'Pick up to {max} qualities you value.',
  'detailsEdit.causes.hint': 'Pick up to {max} causes you care about.',
  'detailsEdit.favorite.empty': 'Add some interests first, then pick your favorite from them.',
  'detailsEdit.languages.hint': 'Pick up to {max} languages you speak.',
  'detailsEdit.languages.searchLabel': 'Search languages',
  'detailsEdit.languages.searchPlaceholder': 'Search',
  'detailsEdit.languages.none': 'No language found.',

  'detailsEdit.sensitive.title': 'Religion and politics',
  'detailsEdit.sensitive.intro':
    'This is sensitive information. It is completely optional and you decide whether anyone sees it.',
  'detailsEdit.sensitive.loadFailed': 'We could not load this. Please try again.',
  'detailsEdit.sensitive.notSet': 'Not shared',
  'detailsEdit.sensitive.stateVisible': '{value}. Visible on your profile.',
  'detailsEdit.sensitive.stateHidden': '{value}. Hidden from your profile.',
  'detailsEdit.sensitive.stateNeverShown': '{value}. Saved, never shown to others.',
  'detailsEdit.sensitive.add': 'Add',
  'detailsEdit.sensitive.add.a11y': 'Add {field}',
  'detailsEdit.sensitive.change': 'Change',
  'detailsEdit.sensitive.change.a11y': 'Change {field}',
  'detailsEdit.sensitive.remove': 'Remove',
  'detailsEdit.sensitive.remove.a11y': 'Remove {field}',
  'detailsEdit.sensitive.pick.title': 'Your {field}',
  'detailsEdit.sensitive.pick.hint': 'Choose one, or skip this by closing without saving.',
  'detailsEdit.sensitive.visible.label': 'Show this on my profile',
  'detailsEdit.sensitive.visible.hint': 'Off by default. Other people only see it if you turn this on.',
  'detailsEdit.sensitive.neverShown':
    '"Prefer not to say" is saved for you but never shown to anyone.',
  'detailsEdit.sensitive.continue': 'Continue',
  'detailsEdit.sensitive.cancel': 'Cancel',
  'detailsEdit.sensitive.saveFailed': 'Your choice may not have been saved. Please try again, or open this screen again later to check.',
  'detailsEdit.sensitive.stateUnknown': 'We could not check what is saved right now. Open this screen again later to see it.',
  'detailsEdit.sensitive.removeFailed': 'This may not have been removed. Please try again, or open this screen again later to check.',

  'detailsEdit.consent.title': 'Before we save this',
  'detailsEdit.consent.lead':
    'Religion and political views are special-category personal data. We only store them if you agree.',
  'detailsEdit.consent.point.optional': 'It is optional. You can skip it and still use everything in BeSync.',
  'detailsEdit.consent.point.hidden':
    'It is hidden by default. Other people only see it if you choose to show it.',
  'detailsEdit.consent.point.remove': 'You can remove it at any time, and your consent is withdrawn with it.',
  'detailsEdit.consent.summary': 'You are about to save: {field}: {value}.',
  'detailsEdit.consent.shown': 'It will be visible on your profile.',
  'detailsEdit.consent.notShown': 'It will not be visible on your profile.',
  'detailsEdit.consent.agree': 'I agree, save',
  'detailsEdit.consent.back': 'Back',

  'detailsEdit.removeConfirm.title': 'Remove {field}?',
  'detailsEdit.removeConfirm.body':
    'We erase it from your profile and withdraw your consent. You can add it again later.',
  'detailsEdit.removeConfirm.confirm': 'Remove',
  'detailsEdit.removeConfirm.cancel': 'Keep it',
} as const;
