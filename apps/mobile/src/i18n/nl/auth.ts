import type { Translations } from '../types';
import type { auth as en } from '../en/auth';

export const auth: Translations<typeof en> = {
  'auth.back': 'Terug',
  'auth.or': 'of',

  'auth.field.email': 'E-mail',
  'auth.field.emailPlaceholder': 'jij@voorbeeld.nl',
  'auth.field.password': 'Wachtwoord',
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
};
