import type { Translations } from '../types';
import type { auth as en } from '../en/auth';

export const auth: Translations<typeof en> = {
  'auth.back': 'Terug',
  'auth.or': 'of',

  'auth.field.email': 'E-mail',
  'auth.field.emailPlaceholder': 'jij@voorbeeld.nl',
  'auth.field.credential': 'Wachtwoord',
  'auth.field.confirmPassword': 'Bevestig wachtwoord',

  'auth.login.title': 'Fijn dat je er weer bent',
  'auth.login.subtitle': 'Log in en ga verder waar je gebleven was.',
  'auth.login.passwordPlaceholder': 'Je wachtwoord',
  'auth.login.forgot': 'Wachtwoord vergeten?',
  'auth.login.submit': 'Inloggen',
  'auth.login.registerPrompt': 'Nog geen account?',
  'auth.login.registerLink': 'Registreren',
  'auth.login.failed': 'Inloggen is niet gelukt. Probeer het opnieuw.',

  'auth.register.title': 'Maak je account aan',
  'auth.register.subtitle': 'Begin met je e-mailadres en een wachtwoord.',
  'auth.register.passwordPlaceholder': 'Minstens 8 tekens',
  'auth.register.confirmPlaceholder': 'Typ het nog een keer',
  'auth.register.submit': 'Account aanmaken',
  'auth.register.loginPrompt': 'Heb je al een account?',
  'auth.register.loginLink': 'Inloggen',
  'auth.register.failed': 'Registreren is niet gelukt. Probeer het opnieuw.',

  'auth.forgot.title': 'Wachtwoord opnieuw instellen',
  'auth.forgot.subtitle': 'Vul je e-mailadres in, dan sturen we je instructies om je wachtwoord opnieuw in te stellen.',
  'auth.forgot.submit': 'Verstuur resetlink',
  'auth.forgot.back': 'Terug naar inloggen',
  'auth.forgot.failed': 'Versturen is niet gelukt. Probeer het opnieuw.',
  'auth.forgot.sent.title': 'Check je e-mail',
  'auth.forgot.sent.body': 'We hebben instructies om je wachtwoord opnieuw in te stellen naar je e-mailadres gestuurd.',

  'auth.social.continueGoogle': 'Doorgaan met Google',
  'auth.social.confirmGoogle': 'Bevestigen met Google',

  'auth.error.invalidCredentials': 'Dat e-mailadres en wachtwoord kloppen niet bij elkaar. Controleer ze en probeer het opnieuw.',
  'auth.error.emailTaken': 'Er is al een account met dit e-mailadres. Probeer in te loggen.',
  'auth.error.tooManyAttempts': 'Te veel pogingen. Wacht een paar minuten en probeer het opnieuw.',
  'auth.error.badInput': 'Er klopt iets niet in je gegevens. Controleer ze en probeer het opnieuw.',
  'auth.error.network': 'We kunnen BeSync niet bereiken. Controleer je verbinding en probeer het opnieuw.',
  'auth.error.server': 'Er ging iets mis aan onze kant. Probeer het zo meteen opnieuw.',
  'auth.error.inactive': 'Dit account kan nu niet gebruikt worden. Neem contact op met support als je denkt dat dit niet klopt.',

  'auth.password.rulesTitle': 'Je wachtwoord heeft nodig',
  'auth.password.rule.length': 'Minstens 8 tekens',
  'auth.password.rule.upper': 'Een hoofdletter',
  'auth.password.rule.lower': 'Een kleine letter',
  'auth.password.rule.number': 'Een cijfer',
  'auth.password.rule.met': 'voldaan',
  'auth.password.rule.open': 'nog niet',
};
