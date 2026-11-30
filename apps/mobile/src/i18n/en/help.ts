/** Help & safety centre (T-122). */
export const help = {
  'help.button': 'Help and safety',
  'help.button.hint': 'Opens safety tips and support',
  'help.intro': 'Tips for meeting safely, and how BeSync handles verification, reports, blocks and your data.',

  'help.tips.title': 'Safety tips for first dates',
  'help.tips.public': 'Meet in a public place, for example a cafe or restaurant.',
  'help.tips.friend': 'Tell a friend where you will be and when.',
  'help.tips.transport': 'Arrange your own way there and back.',
  'help.tips.sober': 'Keep a clear head: go easy on alcohol.',
  'help.tips.leave': 'You can leave at any time, for any reason.',
  'help.tips.call': 'A phone or video call before meeting is optional, but it can help you feel at ease.',

  'help.verification.title': 'How verification works',
  'help.verification.email': 'Email: we send a link to the address you sign in with; tap it to confirm.',
  'help.verification.phone': 'Phone: we send a 6-digit code by SMS or WhatsApp and you enter it in the app.',
  'help.verification.selfie':
    'Selfie: you take a live selfie and we compare it with your profile photo. The selfie is deleted right after the check.',
  'help.verification.note':
    'BeSync does not check government ID. A badge means these checks passed, not that someone is vouched for.',
  'help.verification.cta': 'Open verification',

  'help.reports.title': 'Reports and blocks',
  'help.reports.block':
    'Blocking someone stops them from seeing your profile or contacting you, and closes your chat with them. You can unblock them any time.',
  'help.reports.report':
    'A report also blocks the person. It goes to a moderation queue that our team reviews by hand, and they can take action on the account.',
  'help.reports.noPromise': 'We cannot promise how fast a report is reviewed.',
  'help.reports.cta': 'Blocked users',

  'help.checkin.title': 'Date check-in',
  'help.checkin.what':
    'After a date is confirmed you can pick a check-in time shortly after the start. If notifications are on, you then get one notification asking how your date is going.',
  'help.checkin.private':
    'Only you see it. The notification does not name the other person or the place, and BeSync does not contact anyone for you.',
  'help.checkin.share': 'You can also share the day, time and place with a friend. It uses your phone share sheet.',

  'help.privacy.title': 'Privacy and your data',
  'help.privacy.body': 'You can export your personal data and delete your account in Settings.',
  'help.privacy.policy': 'Privacy policy',
  'help.privacy.terms': 'Terms of service',
  'help.privacy.settings': 'Open settings',

  'help.contact.title': 'Contact support',
  'help.contact.body': 'Questions or something went wrong? Write to us.',
  'help.contact.cta': 'Email support',
  'help.contact.subject': 'BeSync support',
  'help.contact.fallback': 'We could not open your email app. Write to us at {email}.',

  'help.emergency.title': 'In danger',
  'help.emergency.body': 'In immediate danger, call 112.',

  // Help hub v2 (T-211)
  'help.tab.help': 'Get help',
  'help.tab.updates': 'Support updates',
  'help.tabs.label': 'Help sections',
  'help.search.placeholder': 'Search help',
  'help.search.clear': 'Clear search',
  'help.search.empty': 'No articles match "{query}". Try another word, or ask us below.',
  'help.search.count': { one: '{count} article found', other: '{count} articles found' },
  'help.popular.title': 'Popular articles',
  'help.topics.title': 'More topics',
  'help.results.title': 'Results',
  'help.topic.expand': 'Shows the article',
  'help.topic.collapse': 'Hides the article',

  'help.safety.title': 'Safety features',
  'help.safety.subtitle': 'How BeSync helps you stay safe',
  'help.safety.verify': 'Profiles can show badges for a verified email, phone and live selfie.',
  'help.safety.blockReport': 'You can block or report anyone, from their profile or from your chat.',
  'help.safety.checkin': 'After a date is confirmed you can set a private check-in for yourself.',

  'help.verification.subtitle': 'Email, phone and selfie checks',
  'help.reports.subtitle': 'What happens when you block or report',
  'help.reports.updates': 'See my reports',
  'help.checkin.subtitle': 'A private reminder to check in on yourself',
  'help.checkin.define': 'A date check-in is an optional reminder you set for yourself during a date.',
  'help.tips.subtitle': 'Meeting someone for the first time',
  'help.privacy.subtitle': 'Export your data or delete your account',

  'help.question.title': 'Still have a question?',
  'help.question.body': 'Write to us and a person will read it.',

  'help.updates.intro': 'Reports you have sent, and where they stand.',
  'help.updates.emptyTitle': 'No updates yet',
  'help.updates.emptyBody': "If you report someone, you'll see updates here.",
  'help.updates.errorTitle': 'We could not load your reports',
  'help.updates.errorBody': 'Check your connection and try again.',
  'help.updates.retry': 'Try again',
  'help.updates.loading': 'Loading your reports',
  'help.updates.reportedOn': 'Reported {date}',
  'help.updates.reviewedOn': 'Reviewed {date}',
  'help.updates.about': '{reason} · {name}',
  'help.updates.fallbackName': 'Someone',
  'help.updates.status.received': 'Received',
  'help.updates.status.in_review': 'In review',
  'help.updates.status.reviewed': 'Reviewed',
  'help.updates.status.action_taken': 'Action taken',
  'help.updates.statusLabel': 'Status: {status}',
  'help.updates.privacyNote': "To protect everyone's privacy, we can't share more about what happened.",
} as const;
