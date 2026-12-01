import type { Translations } from '../types';
import type { discover as en } from '../en/discover';

export const discover: Translations<typeof en> = {
  'discover.gate.title': 'Voeg een foto toe om mensen te ontdekken',
  'discover.gate.body': 'Profielen hebben minstens één foto nodig voordat je mensen ziet en gezien wordt.',
  'discover.gate.createProfile': 'Profiel maken',
  'discover.gate.continueSetup': 'Setup afronden',
  'discover.gate.addPhoto': 'Foto toevoegen',
  'discover.loadFailed.title': 'Ontdekken kon niet worden geladen',
  'discover.loadFailed.body': 'Controleer je verbinding en probeer het opnieuw.',
  'discover.tryAgain': 'Probeer opnieuw',
  'discover.loading': 'Ontdekken wordt geladen',
  'discover.deck.finding': 'We zoeken mensen voor je',
  'discover.deck.errorTitle': 'Mensen laden is niet gelukt',
  'discover.header.title': 'Ontdekken',
  'discover.header.likesLeft': { one: 'Nog {count} like vandaag', other: 'Nog {count} likes vandaag' }, // NL: owner check
  'discover.header.noLikesLeft': 'Geen likes meer vandaag', // NL: owner check
  'discover.deck.todayTip': 'Je kunt {total} mensen per dag liken. Overslaan is gratis.', // NL: owner check
  'discover.deck.overflow': 'Melden of blokkeren', // NL: owner check
  'discover.hint.dismiss': 'Begrepen', // NL: owner check
  'discover.hint.signal': 'Een Sync Signal is een like met een bericht. Je krijgt er {limit} per dag.', // NL: owner check
  'discover.hint.signalPlain': 'Een Sync Signal is een like met een bericht.', // NL: owner check
  'discover.match.a11y': 'Het is een match met {name}',
  'discover.match.title': 'Jij en {name} vinden elkaar leuk',
  'discover.match.photoYou': 'Jouw foto',
  'discover.match.itemMine': 'Dit vond jij leuk',
  'discover.match.itemTheirs': 'Dit vond {name} leuk',
  'discover.match.signalItemMine': 'Hierop reageerde jij',
  'discover.match.signalItemTheirs': '{name} reageerde hierop',
  'discover.match.sayHi': 'Zeg hoi',
  'discover.match.keepLooking': 'Blijf kijken',
  'discover.vitals.a11y': 'Belangrijkste feiten over {name}',
  'discover.vitals.item': '{field}, {value}',
  'discover.vitals.location': 'Locatie',
  'discover.vitals.more': '{items} +{count}',
  'discover.vitals.centimetres': '{cm} centimeter',
  'discover.vitals.metres': { one: '{count} meter {cm}', other: '{count} meter {cm}' },
  'discover.vitals.metresRound': { one: '{count} meter', other: '{count} meter' },
  'discover.like.opener.label': 'Een idee om te beginnen?',
  'discover.like.opener.use': 'Gebruik deze opener',
  'discover.like.opener.photo': 'Waar is foto {position} genomen?',
  'discover.like.opener.photoPlain': 'Door deze foto moest ik lachen. Wat is het verhaal?',
  'discover.like.opener.prompt': 'Je antwoord op “{question}” maakte me aan het lachen. Hoe kwam je erop?',
  'discover.like.opener.voice': 'Ik vond je antwoord op “{question}” fijn om te horen.',
  'discover.like.opener.profile': 'Hoi {name}, je profiel viel me op.',
  'discover.like.signalToggle': 'Stuur als Sync Signal',
  'discover.like.signalHint': 'Vraagt een bericht van minstens {min} tekens. Nog {remaining} van {limit} over vandaag.',
  'discover.like.signalHintPlain': 'Vraagt een bericht van minstens {min} tekens.',
  'discover.like.signalNeedsNote': 'Schrijf een bericht van minstens {min} tekens om een Sync Signal te sturen.',
  'discover.like.sendSignal': 'Sync Signal versturen',
  'discover.like.itemPhotoA11y': 'De gelikete foto',
  'discover.story.noPhotos': '{name} heeft geen foto’s',
  'discover.today.resetAt': 'Nieuwe mensen om {time}',
  'discover.today.resetMidnight': 'Nieuwe mensen om middernacht',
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
  'discover.like.voiceAnswer': 'Spraakantwoord',
  'discover.like.noteLabel': 'Voeg een berichtje toe (optioneel)',
  'discover.like.noteA11y': 'Berichtje voor {name}',
  'discover.like.notePlaceholderReply': 'Zeg wat je ervan vond…',
  'discover.like.notePlaceholder': 'Wat viel je op aan {name}?',
  'discover.like.privateLabel': 'Privénotitie, alleen jij ziet dit',
  'discover.like.privatePlaceholder': 'Een geheugensteun voor jezelf',
  'discover.like.counter': '{count}/{max}',
  'discover.like.send': 'Like versturen',
  'discover.like.sendAnyway': 'Toch versturen',
  'discover.like.title.profile': 'Like {name}',
  'discover.like.title.photo': 'Like de foto van {name}',
  'discover.like.title.prompt': 'Reageer op {name}',
  'discover.like.title.voice': 'Reageer op het spraakantwoord van {name}',
  'discover.youTwo.title': 'Jullie twee', // NL: owner check
  'discover.story.photoLabel': '{name} foto {position}',
  'discover.story.likeShort': 'Like',
  'discover.story.likePhoto': 'Like foto {position} van {total}',
  'discover.story.likePhotoFallback': 'Like deze foto',
  'discover.story.loadingMore': 'Meer over {name} wordt geladen',
  'discover.undo.label': 'Ongedaan maken',
  'discover.undo.passed': '{name} overgeslagen', // NL: owner check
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
  'discover.story.likeAnswerA11y': 'Like het antwoord op: {prompt}',
  'discover.story.likeVoiceA11y': 'Like het spraakantwoord op: {prompt}',
  'discover.filters.title': 'Filters',
  'discover.filters.button.a11y': 'Filters',
  'discover.filters.button.a11yActive': 'Filters, {count} actief',
  'discover.filters.ageHeading': '{min}–{max}',
  'discover.filters.ageHeadingOpen': '{min}–{max}+',
  'discover.filters.ageHeadingFrom': '{min}+',
  'discover.filters.ageHeadingExact': '{age}',
  'discover.filters.ageMin': 'Minimumleeftijd',
  'discover.filters.ageMax': 'Maximumleeftijd',
  'discover.filters.distance': 'Maximale afstand',
  'discover.filters.distanceKm': '{km} km',
  'discover.filters.distanceUpTo': 'Tot {km} km',
  'discover.filters.noLimit': 'Geen limiet',
  'discover.filters.distanceUnavailable': 'Voeg je locatie toe om op afstand te filteren.',
  'discover.filters.limit': 'Je kunt er maximaal {max} kiezen.',
  'discover.filters.moved':
    'We hebben je Vault-voorkeuren hierheen verplaatst. Dealbreakers werken twee kanten op: mensen die er niet aan voldoen, zien jou ook niet.',
  'discover.filters.privacy': 'Je voorkeuren zijn privé. Ze worden aan niemand getoond.',
  'discover.filters.apply': 'Toon mensen',
  'discover.filters.reset': 'Herstel',
  'discover.filters.empty.title': 'Op dit moment past niemand bij je filters',
  'discover.filters.empty.body': 'Probeer ze ruimer te zetten. Elke dag komen er nieuwe mensen bij.',
  'discover.filters.empty.adjust': 'Filters aanpassen',
  'discover.filters.q.age': 'Hoe oud zijn ze?',
  'discover.filters.q.distance': 'Hoe ver weg zijn ze?',
  'discover.filters.q.height': 'Hoe lang zijn ze?',
  'discover.filters.q.intentions': 'Waar zijn ze naar op zoek?',
  'discover.filters.q.languages': 'Welke talen spreken ze?',
  'discover.filters.q.familyPlans': 'Willen ze kinderen?',
  'discover.filters.q.smoking': 'Roken ze?',
  'discover.filters.q.education': 'Wat is hun opleiding?',
  'discover.filters.q.exercise': 'Hoe vaak sporten ze?',
  'discover.filters.q.drinking': 'Drinken ze?',
  'discover.filters.q.kids': 'Hebben ze kinderen?',
  'discover.filters.q.starSign': 'Wat is hun sterrenbeeld?',
  'discover.filters.name.age': 'Leeftijd',
  'discover.filters.name.distance': 'Afstand',
  'discover.filters.ageYears': '{count} jaar',
  'discover.filters.ageYearsOpen': '{count} jaar of ouder',
  'discover.filters.heightMin': 'Minimale lengte',
  'discover.filters.heightMax': 'Maximale lengte',
  'discover.filters.heightCm': '{cm} cm',
  'discover.filters.heightAny': 'Elke lengte',
  'discover.filters.heightHeadingRange': '{min}–{max}',
  'discover.filters.heightHeadingFrom': 'Vanaf {min}',
  'discover.filters.heightHeadingUpTo': 'Tot {max}',
  'discover.filters.heightUnit.a11y': 'Eenheid van lengte',
  'discover.filters.heightUnit.cm': 'cm',
  'discover.filters.heightUnit.ft': 'ft',
  'discover.filters.clearA11y': 'Verwijder het filter {name}',
  'discover.filters.verified': 'Alleen geverifieerd',
  'discover.filters.verifiedExplain':
    'Geverifieerde mensen hebben met een selfie of een ID-check bevestigd dat hun foto’s echt van hen zijn.',
  'discover.filters.section.basics': 'Basis', // NL: owner check
  'discover.filters.section.preferences': 'Voorkeuren', // NL: owner check
  'discover.filters.basicsHint': 'Geldt altijd.', // NL: owner check
  'discover.filters.preferencesHint': 'Wie past, komt eerst. Maak een voorkeur een dealbreaker om alleen matches te zien.', // NL: owner check
  'discover.filters.runOut': 'Toon anderen als ik door mijn opties heen ben', // NL: owner check
  'discover.filters.runOutHint': 'Vergroot de leeftijdsgrens met maximaal 3 jaar en de afstand met maximaal 25%. Nooit voorbij een dealbreaker.', // NL: owner check
  'discover.filters.openToAll': 'Open voor iedereen', // NL: owner check
  'discover.filters.addYoursFirst': 'Vul eerst die van jou in', // NL: owner check
  'discover.filters.addYoursHint': 'Opent je profiel zodat je dit eerst invult', // NL: owner check
  'discover.filters.dealbreaker': 'Dealbreaker', // NL: owner check
  'discover.filters.dealbreakerExplain': 'Toon alleen mensen die passen. Zij zien jou ook niet als jij niet bij hen past.', // NL: owner check
  'discover.filters.dealbreakerEmpty': 'Mensen die dit niet hebben ingevuld, zie je niet.', // NL: owner check
  'discover.filters.dealbreakerPick': 'Kies eerst iets om er een dealbreaker van te maken.', // NL: owner check
  'discover.filters.dealbreakerFull': 'Je kunt maximaal {max} dealbreakers hebben. Zet er een uit om een andere toe te voegen.', // NL: owner check
  'discover.filters.done': 'Klaar', // NL: owner check
  'discover.filters.applyCount': 'Toon {count} mensen', // NL: owner check
  'discover.filters.applyCapped': 'Toon {count}+ mensen', // NL: owner check
  'discover.filters.advice': 'Als je {name} uitzet, komen er ongeveer {count} mensen bij.', // NL: owner check
  'discover.filters.adviceMore': 'Als je {name} uitzet, komen er meer dan {count} mensen bij.', // NL: owner check
  'discover.filters.resetTitle': 'Filters herstellen?', // NL: owner check
  'discover.filters.resetMessage': 'Dit wist al je filters en voorkeuren.', // NL: owner check
  'discover.filters.resetHint': 'Wist alle filters nadat je bevestigt', // NL: owner check
  'discover.filters.verifiedValue': 'Alleen geverifieerd', // NL: owner check
  'discover.filters.q.cannabis': 'Gebruiken ze cannabis?', // NL: owner check
  'discover.filters.q.verified': 'Alleen geverifieerde mensen?', // NL: owner check
  'discover.filters.name.verified': 'Geverifieerd', // NL: owner check
  'discover.filters.name.intentions': 'Op zoek naar', // NL: owner check
  'discover.filters.name.lookingFor': "Eigenschappen die ze waarderen", // NL: owner check
  'discover.filters.q.lookingFor': "Wat waarderen ze in een partner?", // NL: owner check
  'discover.filters.applyFew': "Bekijk wie er past", // NL: owner check
  'discover.filters.q.interests': 'Waar houden ze van?', // NL: owner check
  'discover.filters.tab.a11y': 'Filtergroepen', // NL: owner check
  'discover.filters.tab.basic': 'Basis', // NL: owner check
  'discover.filters.tab.advanced': 'Geavanceerd', // NL: owner check
  'discover.filters.tab.advancedCount': 'Geavanceerd · {count}', // NL: owner check
  'discover.filters.section.advanced': 'Geavanceerd', // NL: owner check
  'discover.filters.advancedFree': 'Je basisfilters zijn altijd gratis. Geavanceerde filters horen bij Premium.', // NL: owner check
  'discover.filters.premiumChip': 'Premium', // NL: owner check
  'discover.filters.premiumHint': 'Hoort bij Premium. Opent een uitleg', // NL: owner check
  'discover.filters.pausedValue': 'Gepauzeerd · terug met Premium', // NL: owner check
  'discover.filters.premium.what': 'Kies wat je wilt bij "{name}". Wie past komt eerst, en je kunt er een dealbreaker van maken.', // NL: owner check
  'discover.filters.premium.comes': 'Dit filter hoort bij Premium.', // NL: owner check
  'discover.filters.premium.see': 'Bekijk Premium', // NL: owner check
  'discover.filters.premium.notNow': 'Nu niet', // NL: owner check
  'discover.filters.heightSelfReported': 'Lengte is zelf opgegeven, zie het als richtlijn.', // NL: owner check
  'discover.filters.noneYet': "Nog maar heel weinig mensen passen. Probeer een filter ruimer te zetten.", // NL: owner check
  'discover.filters.showYoursFirst': "Toon het eerst op je profiel", // NL: owner check
  'discover.filters.showYoursHint': "Opent je profiel zodat je dit veld eerst zichtbaar maakt", // NL: owner check
};
