import type { editorV3 as en } from '../en/editorV3';
import type { Translations } from '../types';

/** NL strings for the profile editor v3 (T-219). Marked for a native check. */
export const editorV3: Translations<typeof en> = {
  // Zichtbaarheid per veld
  'editorV3.visibility.label': 'Tonen op profiel',
  'editorV3.visibility.on': 'Anderen kunnen dit zien.',
  'editorV3.visibility.off': 'Alleen jij kunt dit zien.',
  'editorV3.visibility.a11y': '{field} tonen op je profiel',
  'editorV3.dealbreaker.helper': 'Laat je dit leeg of verberg je het, dan zien mensen met een dealbreaker hierop jou niet.', // NL: owner check
  'editorV3.hidden': 'Verborgen',
  'editorV3.hidden.a11y': 'verborgen op je profiel',

  // Lengtewiel
  'editorV3.height.units': 'Eenheid van lengte',
  'editorV3.height.unitCm': 'cm',
  'editorV3.height.unitFt': 'ft/in',
  'editorV3.height.wheel': 'Lengte',
  'editorV3.height.wheelHint': 'Veeg omhoog of omlaag, of gebruik de aanpasacties.',
  'editorV3.height.increase': 'Langer',
  'editorV3.height.decrease': 'Korter',

  // Woonplaats zoeken
  'editorV3.city.label': 'Zoek een plaats',
  'editorV3.city.placeholder': 'Begin met typen',
  'editorV3.city.hint': 'Kies een suggestie of typ zelf. We bewaren alleen de naam.',
  'editorV3.city.suggestions': 'Suggesties',

  // Coaching
  'editorV3.coach.title': 'Je profiel',
  'editorV3.coach.category.basics': 'Basis',
  'editorV3.coach.category.photos': "Foto's",
  'editorV3.coach.category.prompts': 'Prompts',
  'editorV3.coach.category.more': 'Meer over jou',
  'editorV3.coach.category.a11y': '{label}, {done} van {total}. Ga naar dit onderdeel.',
  'editorV3.coach.next': 'Volgende stap',
  'editorV3.coach.go.a11y': 'Ga naar: {step}',
  'editorV3.coach.helpful': 'Nuttig',
  'editorV3.coach.notHelpful': 'Niet nuttig',
  'editorV3.coach.feedback.question': 'Was deze stap nuttig?',
  'editorV3.coach.feedback.thanks': 'Bedankt, genoteerd.',
  'editorV3.coach.allDone': 'De basis staat. Goed bezig.',
  'editorV3.coach.step.photos': 'Voeg een {ordinal} foto toe',
  'editorV3.coach.step.prompts': 'Beantwoord een {ordinal} prompt',
  'editorV3.coach.step.bio': 'Schrijf een korte bio',
  'editorV3.coach.step.heightCm': 'Voeg je lengte toe',
  'editorV3.coach.step.jobTitle': 'Voeg je werk toe',
  'editorV3.coach.step.educationLevel': 'Voeg je opleiding toe',
  'editorV3.coach.step.homeCity': 'Voeg je woonplaats toe',
  'editorV3.coach.step.kidsWants': 'Geef aan of je kinderen wilt',
  'editorV3.coach.step.interests': 'Kies je interesses',
  'editorV3.coach.step.languages': 'Voeg de talen toe die je spreekt',
  'editorV3.coach.step.lookingFor': 'Geef aan waar je naar zoekt',
  'editorV3.coach.step.values': 'Kies eigenschappen die je waardeert',
  'editorV3.coach.step.causes': 'Kies doelen waar je om geeft',
  'editorV3.coach.step.exercise': 'Geef aan hoe vaak je sport',
  'editorV3.coach.step.drinking': 'Voeg je drinkgewoonten toe',
  'editorV3.coach.step.smoking': 'Voeg je rookgewoonten toe',
  'editorV3.coach.why.photos': "Meer foto's laten meer zien van wie je bent.",
  'editorV3.coach.why.prompts': 'Met prompts begin je makkelijk een gesprek.',
  'editorV3.coach.why.bio': 'Een paar regels geven een beeld van jou.',
  'editorV3.coach.why.heightCm': 'Veel mensen filteren op lengte.',
  'editorV3.coach.why.jobTitle': 'Dan hebben mensen iets om naar te vragen.',
  'editorV3.coach.why.educationLevel': 'Zo vinden de juiste mensen je sneller.',
  'editorV3.coach.why.homeCity': 'Zo zien mensen waar je vandaan komt.',
  'editorV3.coach.why.kidsWants': 'Voor veel mensen is dit een vroeg kernpunt.',
  'editorV3.coach.why.interests': 'Gedeelde interesses maken een eerste bericht makkelijker.',
  'editorV3.coach.why.languages': 'Zo zien mensen met wie je makkelijk praat.',
  'editorV3.coach.why.lookingFor': 'Zo zien mensen waar je op hoopt.',
  'editorV3.coach.why.values': 'Zo zien mensen wat je belangrijk vindt in een partner.',
  'editorV3.coach.why.causes': 'Zo zien mensen waar je om geeft.',
  'editorV3.coach.why.exercise': 'Het zegt veel over je dagelijkse ritme.',
  'editorV3.coach.why.drinking': 'Zo voorkom je vroeg een mismatch.',
  'editorV3.coach.why.smoking': 'Zo voorkom je vroeg een mismatch.',

  // Editor chrome, bio card and the kids group
  'editorV3.tabs.a11y': 'Bewerken of voorbeeld',
  'editorV3.group.kids': 'Kinderen',
  'editorV3.bio.placeholder': 'Schrijf een paar warme regels over jezelf',
  'editorV3.bio.more': 'meer',
  'editorV3.bio.hint': 'Opent de bio-editor',

  // Verificatie
  'editorV3.section.verification': 'Verificatie',
  'editorV3.verification.row': 'Verificatie',
  'editorV3.verification.done': 'Geverifieerd',
  'editorV3.verification.partial': '{done} van {total} controles',
  'editorV3.verification.none': 'Verifieer',

  // Schrijftips
  'editorV3.tips.button': 'Tips krijgen',
  'editorV3.tips.button.a11y': 'Krijg privétips voor deze tekst',
  'editorV3.tips.hide': 'Tips verbergen',
  'editorV3.tips.private': 'Privé. Tips worden op je telefoon berekend en je tekst wordt nooit aangepast of verstuurd.',
  'editorV3.tips.title': 'Tips',
  'editorV3.tips.empty': 'Schrijf eerst een paar woorden en vraag dan om tips.',
  'editorV3.tips.good': 'Dit leest fijn. Geen tips.',
  'editorV3.tips.tooShort': 'Dit is vrij kort. Nog een zin geeft mensen iets om op te reageren.',
  'editorV3.tips.generic': 'Veel mensen schrijven dit. Welk specifiek moment of detail past alleen bij jou?',
  'editorV3.tips.noDetail': 'Voeg iets concreets toe, zoals een plek, een naam of een moment, zodat het echt naar jou klinkt.',
  'editorV3.tips.allCaps': 'Alleen hoofdletters kan overkomen als schreeuwen. Gewone letters zijn vriendelijker.',
};
