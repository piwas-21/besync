import type { SupportedLocale } from './types'
import { BRAND_COLORS, baseStyles, buttonStyle, footerStyle } from './brand'
import { preheaderTexts } from './content'
import {
  getDarkModeStyles,
  getLogoHtml,
  getPreheaderHtml,
  getSocialIconsHtml,
  getUnsubscribeHtml,
  getUnsubscribeUrl,
} from './helpers'

// ============================================================================
// WAITLIST CONFIRMATION TEMPLATES
// ============================================================================

interface WaitlistTemplateContent {
  subject: string
  heading: string
  body: string
  cta: string
  footer: string
}

const waitlistTemplates: Record<SupportedLocale, WaitlistTemplateContent> = {
  en: {
    subject: "Welcome to BeSync — You're on the list! 🎉",
    heading: "You're In!",
    body: "Thank you for joining the BeSync waitlist. We're building something special — a dating app that prioritizes genuine connection over endless swiping. You'll be among the first to experience it.",
    cta: 'Visit BeSync',
    footer:
      'You received this email because you signed up for the BeSync waitlist.',
  },
  nl: {
    subject: 'Welkom bij BeSync — Je staat op de lijst! 🎉',
    heading: 'Je bent erbij!',
    body: 'Bedankt voor je aanmelding op de BeSync wachtlijst. We bouwen iets bijzonders — een dating app die echte connectie prioriteit geeft boven eindeloos swipen. Jij bent een van de eersten die het mag ervaren.',
    cta: 'Bezoek BeSync',
    footer:
      'Je ontvangt deze e-mail omdat je je hebt aangemeld voor de BeSync wachtlijst.',
  },
  tr: {
    subject: "BeSync'e Hoş Geldiniz — Listedesiniz! 🎉",
    heading: 'Kayıt Oldunuz!',
    body: "BeSync bekleme listesine katıldığınız için teşekkürler. Özel bir şey inşa ediyoruz — sonsuz kaydırma yerine gerçek bağlantıyı önceliklendiren bir arkadaşlık uygulaması. İlk deneyimleyenler arasında olacaksınız.",
    cta: "BeSync'i Ziyaret Et",
    footer:
      'Bu e-postayı BeSync bekleme listesine kaydolduğunuz için aldınız.',
  },
  fr: {
    subject: 'Bienvenue sur BeSync — Vous êtes sur la liste ! 🎉',
    heading: 'Vous êtes inscrit !',
    body: "Merci de rejoindre la liste d'attente BeSync. Nous construisons quelque chose de spécial — une application de rencontre qui privilégie les vraies connexions plutôt que le swipe infini. Vous serez parmi les premiers à l'expérimenter.",
    cta: 'Visiter BeSync',
    footer:
      "Vous avez reçu cet email car vous vous êtes inscrit sur la liste d'attente BeSync.",
  },
  de: {
    subject: 'Willkommen bei BeSync — Du bist auf der Liste! 🎉',
    heading: 'Du bist dabei!',
    body: 'Danke, dass du dich für die BeSync Warteliste angemeldet hast. Wir bauen etwas Besonderes — eine Dating-App, die echte Verbindungen über endloses Swipen stellt. Du wirst unter den Ersten sein, die es erleben.',
    cta: 'BeSync besuchen',
    footer:
      'Du hast diese E-Mail erhalten, weil du dich für die BeSync Warteliste angemeldet hast.',
  },
  es: {
    subject: 'Bienvenido a BeSync — ¡Estás en la lista! 🎉',
    heading: '¡Estás dentro!',
    body: 'Gracias por unirte a la lista de espera de BeSync. Estamos construyendo algo especial — una app de citas que prioriza conexiones genuinas sobre el deslizar infinito. Serás de los primeros en experimentarlo.',
    cta: 'Visitar BeSync',
    footer:
      'Recibiste este correo porque te inscribiste en la lista de espera de BeSync.',
  },
}

/**
 * Generate waitlist confirmation email HTML — Premium Version
 */
export function getWaitlistEmailHtml(locale: SupportedLocale, email?: string): string {
  const content = waitlistTemplates[locale] ?? waitlistTemplates.en
  const preheader = preheaderTexts.waitlist[locale] ?? preheaderTexts.waitlist.en
  const safeEmail = email ?? ''

  return `
<!DOCTYPE html>
<html lang="${locale}" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${content.subject}</title>
  ${getDarkModeStyles()}
  <!--[if mso]>
  <noscript>
    <xml>
      <o:OfficeDocumentSettings>
        <o:PixelsPerInch>96</o:PixelsPerInch>
      </o:OfficeDocumentSettings>
    </xml>
  </noscript>
  <![endif]-->
</head>
<body class="email-body" style="${baseStyles} margin: 0; padding: 0;">
  ${getPreheaderHtml(preheader)}
${'  '}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
    <tr>
      <td>
        <!-- Logo -->
        ${getLogoHtml()}

        <!-- Main Content -->
        <div class="email-card" style="background: linear-gradient(135deg, rgba(34, 211, 238, 0.1), rgba(167, 139, 250, 0.1)); border: 1px solid rgba(148, 163, 184, 0.2); border-radius: 16px; padding: 40px; text-align: center;">
          <h1 class="email-heading" style="font-size: 32px; font-weight: 700; margin: 0 0 16px 0; color: ${BRAND_COLORS.textPrimary};">
            ${content.heading}
          </h1>
          <p class="email-text" style="font-size: 16px; line-height: 1.6; color: ${BRAND_COLORS.textSecondary}; margin: 0 0 32px 0;">
            ${content.body}
          </p>
          <a href="https://besync.app" style="${buttonStyle}">
            ${content.cta}
          </a>
        </div>

        <!-- Footer -->
        <div style="${footerStyle}">
          <!-- Social Icons -->
          ${getSocialIconsHtml()}
${'          '}
          <p class="email-text" style="margin: 0 0 8px 0;">${content.footer}</p>
          <p style="margin: 0;">
            <a href="https://besync.app/privacy" style="color: ${BRAND_COLORS.textSecondary};">Privacy</a> ·
            <a href="https://besync.app" style="color: ${BRAND_COLORS.textSecondary};">besync.app</a>
          </p>
${'          '}
          <!-- Unsubscribe Link (GDPR/CAN-SPAM) -->
          ${safeEmail ? getUnsubscribeHtml(safeEmail, locale) : ''}
${'          '}
          <p style="margin: 16px 0 0 0; color: #475569;">© ${new Date().getFullYear()} BeSync. All rights reserved.</p>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>
`.trim()
}

/**
 * Get waitlist email subject line for locale
 */
export function getWaitlistEmailSubject(locale: SupportedLocale): string {
  return waitlistTemplates[locale]?.subject ?? waitlistTemplates.en.subject
}

/**
 * Get List-Unsubscribe headers for email
 * These enable Gmail/Outlook one-click unsubscribe buttons
 */
export function getListUnsubscribeHeaders(email: string): Record<string, string> {
  const unsubscribeUrl = getUnsubscribeUrl(email)
  return {
    'List-Unsubscribe': `<${unsubscribeUrl}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  }
}
