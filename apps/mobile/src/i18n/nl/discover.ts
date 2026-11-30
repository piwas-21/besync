import type { Translations } from '../types';
import type { discover as en } from '../en/discover';

export const discover: Translations<typeof en> = {
  'discover.gate.title': 'Voeg een foto toe om mensen te ontdekken',
  'discover.gate.body': 'Profielen hebben minstens één foto nodig voordat je mensen ziet en gezien wordt.',
  'discover.gate.createProfile': 'Profiel maken',
  'discover.gate.addPhoto': 'Foto toevoegen',
  'discover.loadFailed.title': 'Ontdekken kon niet worden geladen',
  'discover.loadFailed.body': 'Controleer je verbinding en probeer het opnieuw.',
  'discover.tryAgain': 'Probeer opnieuw',
  'discover.loading': 'Ontdekken wordt geladen',
  'discover.deck.finding': 'We zoeken mensen voor je',
  'discover.deck.errorTitle': 'Mensen laden is niet gelukt',
  'discover.header.title': 'Ontdekken',
  'discover.header.likesLeft': { one: '{count} like over vandaag', other: '{count} likes over vandaag' }, // NL: owner check
  'discover.header.noLikesLeft': 'Geen likes meer vandaag', // NL: owner check
  'discover.strip.title': 'Jullie allebei…', // NL: owner check
  'discover.deck.todayTip': 'Je kunt {total} mensen per dag liken. Overslaan is gratis, en morgen komen er nieuwe mensen.', // NL: owner check
  'discover.deck.overflow': 'Melden of blokkeren', // NL: owner check
  'discover.hint.dismiss': 'Begrepen', // NL: owner check
  'discover.hint.signal': 'Een Sync Signal is een like met een bericht — je hebt er {limit} per dag.', // NL: owner check
  'discover.hint.signalPlain': 'Een Sync Signal is een like met een bericht.', // NL: owner check
  'discover.deck.match': 'Het is een match met {name}!',
  'discover.deck.sendFailed': 'Je like kon niet worden verstuurd. Probeer het opnieuw.',
  'discover.deck.gone': 'Dit profiel is niet meer beschikbaar.',
  'discover.signal.sent': 'Sync Signal verstuurd. Je bericht is onderweg naar {name}.',
  'discover.signal.title': 'Stuur een Sync Signal',
  'discover.signal.thisPerson': 'deze persoon',
  'discover.signal.intro': 'Vertel {name} wat je opviel. Een doordacht bericht maakt veel verschil.',
  'discover.signal.remaining': 'Nog {remaining} van {limit} over vandaag',
  'discover.signal.placeholder': 'Waarom neem je contact op? (minstens {min} tekens)',
  'discover.signal.inputLabel': 'Bericht voor je Sync Signal',
  'discover.signal.send': 'Versturen',
  'discover.signal.sendLabel': 'Sync Signal versturen',
  'discover.signal.continue': 'Doorgaan',
  'discover.like.hello': 'Zeg hallo tegen {name}. Een berichtje is optioneel, maar maakt het makkelijker om een gesprek te beginnen.',
  'discover.like.photoHint': 'Je liket deze foto.',
  'discover.like.voiceAnswer': 'Spraakantwoord',
  'discover.like.noteLabel': 'Voeg een berichtje toe (optioneel)',
  'discover.like.noteA11y': 'Berichtje voor {name}',
  'discover.like.notePlaceholderReply': 'Zeg wat je ervan vond…',
  'discover.like.notePlaceholder': 'Wat viel je op aan {name}?',
  'discover.like.privateLabel': 'Privénotitie, alleen jij ziet dit',
  'discover.like.privatePlaceholder': 'Een geheugensteun voor jezelf',
  'discover.like.counter': '{count}/{max}',
  'discover.like.send': 'Versturen',
  'discover.like.sendAnyway': 'Toch versturen',
  'discover.like.title.profile': 'Like {name}',
  'discover.like.title.photo': 'Like de foto van {name}',
  'discover.like.title.prompt': 'Reageer op {name}',
  'discover.like.title.voice': 'Reageer op het spraakantwoord van {name}',
  'discover.whyYouTwo.title': 'Waarom jullie',
  'discover.story.photoLabel': '{name} foto {position}',
  'discover.story.likePhoto': 'Like foto {position} van {name}',
  'discover.story.loadingMore': 'Meer over {name} wordt geladen',
  'discover.undo.label': 'Ongedaan maken',
  'discover.undo.passed': 'Niet voor {name}', // NL: owner check
  'discover.undo.a11y': "Laatste 'niet voor mij' ongedaan maken",
  'discover.undo.gone': 'Dat profiel is niet meer beschikbaar',
  'discover.undo.failed': 'Ongedaan maken lukte niet, probeer het opnieuw',
  'discover.story.pass': 'Niet voor mij',
  'discover.story.like': 'Like {name}',
  'discover.story.signal': 'Sync Signal', // NL: owner check
  'discover.story.signalA11y': 'Stuur een Sync Signal', // NL: owner check
  'discover.signalError.empty': 'Schrijf een kort bericht over waarom je contact opneemt.',
  'discover.signalError.tooShort': 'Je bericht moet minstens {min} tekens bevatten.',
  'discover.signalError.tooLong': 'Je bericht mag maximaal {max} tekens bevatten.',
  'discover.signalError.limitFree': 'Je hebt de Sync Signals van vandaag gebruikt.',
  'discover.signalError.limitRefresh': 'Je hebt de Sync Signals van vandaag gebruikt. Morgen zijn er weer nieuwe.',
  'discover.signalError.learnPremium': 'Lees meer over Premium',
  'discover.signalError.alreadySent': 'Je hebt deze persoon al een Sync Signal gestuurd.',
  'discover.signalError.restricted': 'Met je account kun je nu geen Sync Signals sturen.',
  'discover.signalError.verify': 'Verifieer je e-mailadres of telefoonnummer om Sync Signals te sturen.',
  'discover.signalError.goVerification': 'Ga naar verificatie',
  'discover.signalError.gone': 'Dit profiel is niet meer beschikbaar.',
  'discover.signalError.badRequest': 'Dit Sync Signal kon niet worden verstuurd. Controleer je bericht.',
  'discover.signalError.generic': 'Er ging iets mis. Probeer het opnieuw.',
  'discover.today.title': 'Dat was de selectie van vandaag — morgen nieuwe mensen',
  'discover.today.picksLeft': {
    one: 'Je hebt nog {count} keuze over. Nieuwe mensen verschijnen zodra ze zich aanmelden, en morgen komt er een nieuwe selectie.',
    other:
      'Je hebt nog {count} keuzes over. Nieuwe mensen verschijnen zodra ze zich aanmelden, en morgen komt er een nieuwe selectie.',
  },
  'discover.today.seen': 'Je hebt de {limit} mensen van vandaag gezien. Besteed de avond aan de gesprekken die je hebt.',
  'discover.today.evening': 'Besteed de avond aan de gesprekken die je hebt.',
  'discover.today.openChats': 'Open je chats',
  'discover.today.managePremium': 'Premium beheren',
  'discover.yourTurn.title': 'Er wachten mensen op je', // NL: owner check
  'discover.yourTurn.count': {
    one: '{count} van de {cap} chats wacht op je antwoord', // NL: owner check
    other: '{count} van de {cap} chats wachten op je antwoord', // NL: owner check
  },
  'discover.yourTurn.body': 'Om gesprekken vriendelijk en echt te houden, kunnen er maar een paar tegelijk op jou wachten. Beantwoord er een, of sluit er een op een vriendelijke manier af, en dan kun je weer iemand nieuws benaderen.', // NL: owner check
  'discover.yourTurn.goToChats': 'Naar chats', // NL: owner check
  'discover.yourTurn.notNow': 'Niet nu', // NL: owner check
  'discover.story.reply': 'Reageren', // NL: owner check
  'discover.story.replyA11y': 'Reageren op: {prompt}', // NL: owner check
  'discover.filters.title': 'Filters',
  'discover.filters.button.label': 'Filters', // NL: owner check
  'discover.filters.button.labelActive': 'Filters · {count}', // NL: owner check
  'discover.filters.button.a11y': 'Filters',
  'discover.filters.button.a11yActive': 'Filters, {count} actief',
  'discover.filters.age': 'Leeftijd',
  'discover.filters.ageRange': '{min} tot {max}',
  'discover.filters.ageMin': 'Minimumleeftijd',
  'discover.filters.ageMax': 'Maximumleeftijd',
  'discover.filters.distance': 'Maximale afstand',
  'discover.filters.distanceKm': '{km} km',
  'discover.filters.noLimit': 'Geen limiet',
  'discover.filters.distanceUnavailable': 'Voeg je locatie toe om op afstand te filteren.',
  'discover.filters.intentions': 'Op zoek naar',
  'discover.filters.anyHint': 'Niets geselecteerd betekent iedereen.',
  'discover.filters.limit': 'Je kunt er maximaal {max} kiezen.',
  'discover.filters.vault': 'Uit je Vault',
  'discover.filters.apply': 'Toon mensen',
  'discover.filters.reset': 'Herstel',
  'discover.filters.resetHint': 'Herstel gaat terug naar je Vault-waarden.',
  'discover.filters.empty.title': 'Op dit moment past niemand bij je filters',
  'discover.filters.empty.body': 'Probeer ze ruimer te zetten. Elke dag komen er nieuwe mensen bij.',
  'discover.filters.empty.adjust': 'Filters aanpassen',
};
