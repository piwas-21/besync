import type { SupportedLocale } from './types'
import { BRAND_COLORS, baseStyles, buttonStyle, footerStyle } from './brand'
import { preheaderTexts } from './content'
import {
  getDarkModeStyles,
  getLogoHtml,
  getPreheaderHtml,
  getSocialIconsHtml,
  getUnsubscribeHtml,
} from './helpers'

// ============================================================================
// ALREADY REGISTERED REMINDER TEMPLATES
// ============================================================================

interface AlreadyRegisteredTemplateContent {
  subject: string
  heading: string
  body: string
  cta: string
  footer: string
}

const alreadyRegisteredTemplates: Record<SupportedLocale, AlreadyRegisteredTemplateContent> = {
  en: {
    subject: "You're already on the BeSync waitlist! ✅",
    heading: 'Good News!',
    body: "You're already on our waitlist — no need to sign up again! We'll notify you as soon as BeSync is ready for you. Thank you for your enthusiasm!",
    cta: 'Visit BeSync',
    footer:
      'You received this email because you tried to join the BeSync waitlist with an already-registered email.',
  },
  nl: {
    subject: 'Je staat al op de BeSync wachtlijst! ✅',
    heading: 'Goed nieuws!',
    body: 'Je staat al op onze wachtlijst — je hoeft je niet opnieuw aan te melden! We laten je weten zodra BeSync klaar is voor jou. Bedankt voor je enthousiasme!',
    cta: 'Bezoek BeSync',
    footer:
      'Je ontvangt deze e-mail omdat je probeerde je aan te melden voor de BeSync wachtlijst met een al geregistreerd e-mailadres.',
  },
  tr: {
    subject: 'Zaten BeSync bekleme listesindesiniz! ✅',
    heading: 'İyi Haber!',
    body: 'Zaten bekleme listemizdesiniz — tekrar kaydolmanıza gerek yok! BeSync sizin için hazır olduğunda sizi bilgilendireceğiz. İlginiz için teşekkürler!',
    cta: "BeSync'i Ziyaret Et",
    footer:
      'Bu e-postayı, zaten kayıtlı olan bir e-posta ile BeSync bekleme listesine katılmaya çalıştığınız için aldınız.',
  },
  fr: {
    subject: "Vous êtes déjà sur la liste d'attente BeSync ! ✅",
    heading: 'Bonne nouvelle !',
    body: "Vous êtes déjà sur notre liste d'attente — pas besoin de vous réinscrire ! Nous vous préviendrons dès que BeSync sera prêt pour vous. Merci pour votre enthousiasme !",
    cta: 'Visiter BeSync',
    footer:
      "Vous avez reçu cet email car vous avez essayé de rejoindre la liste d'attente BeSync avec un email déjà enregistré.",
  },
  de: {
    subject: 'Du bist bereits auf der BeSync Warteliste! ✅',
    heading: 'Gute Nachrichten!',
    body: 'Du bist bereits auf unserer Warteliste — du musst dich nicht erneut anmelden! Wir benachrichtigen dich, sobald BeSync für dich bereit ist. Danke für deine Begeisterung!',
    cta: 'BeSync besuchen',
    footer:
      'Du hast diese E-Mail erhalten, weil du versucht hast, dich mit einer bereits registrierten E-Mail für die BeSync Warteliste anzumelden.',
  },
  es: {
    subject: '¡Ya estás en la lista de espera de BeSync! ✅',
    heading: '¡Buenas noticias!',
    body: 'Ya estás en nuestra lista de espera — ¡no necesitas inscribirte de nuevo! Te notificaremos cuando BeSync esté listo para ti. ¡Gracias por tu entusiasmo!',
    cta: 'Visitar BeSync',
    footer:
      'Recibiste este correo porque intentaste unirte a la lista de espera de BeSync con un correo ya registrado.',
  },
}

/**
 * Generate already-registered reminder email HTML — Premium Version
 */
export function getAlreadyRegisteredEmailHtml(locale: SupportedLocale, email?: string): string {
  const content = alreadyRegisteredTemplates[locale] ?? alreadyRegisteredTemplates.en
  const preheader = preheaderTexts.alreadyRegistered[locale] ?? preheaderTexts.alreadyRegistered.en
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
 * Get already-registered email subject line for locale
 */
export function getAlreadyRegisteredEmailSubject(locale: SupportedLocale): string {
  return alreadyRegisteredTemplates[locale]?.subject ?? alreadyRegisteredTemplates.en.subject
}
