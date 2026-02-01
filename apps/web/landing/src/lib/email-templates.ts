/**
 * BeSync Email Templates
 * Professional, multilingual email templates for waitlist and contact notifications
 */

// ============================================================================
// TYPES
// ============================================================================

export type SupportedLocale = 'en' | 'nl' | 'tr' | 'fr' | 'de' | 'es'

export interface ContactNotificationData {
  name: string
  email: string
  subject: string
  message: string
  timestamp: string
}

// ============================================================================
// BRAND COLORS & STYLES
// ============================================================================

const BRAND_COLORS = {
  bioCyan: '#22d3ee',
  electricViolet: '#a78bfa',
  darkBg: '#020617',
  cardBg: '#0f172a',
  textPrimary: '#f8fafc',
  textSecondary: '#94a3b8',
}

const baseStyles = `
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  background-color: ${BRAND_COLORS.darkBg};
  color: ${BRAND_COLORS.textPrimary};
`

const buttonStyle = `
  display: inline-block;
  padding: 14px 32px;
  background: linear-gradient(135deg, ${BRAND_COLORS.bioCyan}, ${BRAND_COLORS.electricViolet});
  color: ${BRAND_COLORS.darkBg};
  text-decoration: none;
  border-radius: 8px;
  font-weight: 600;
  font-size: 16px;
`

const footerStyle = `
  margin-top: 40px;
  padding-top: 24px;
  border-top: 1px solid #1e293b;
  text-align: center;
  color: ${BRAND_COLORS.textSecondary};
  font-size: 12px;
`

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
 * Generate waitlist confirmation email HTML
 */
export function getWaitlistEmailHtml(locale: SupportedLocale): string {
  const content = waitlistTemplates[locale] ?? waitlistTemplates.en

  return `
<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${content.subject}</title>
</head>
<body style="${baseStyles} margin: 0; padding: 0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
    <tr>
      <td>
        <!-- Logo -->
        <div style="text-align: center; margin-bottom: 32px;">
          <span style="font-size: 28px; font-weight: 700; background: linear-gradient(135deg, ${BRAND_COLORS.bioCyan}, ${BRAND_COLORS.electricViolet}); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">BeSync</span>
        </div>

        <!-- Main Content -->
        <div style="background: linear-gradient(135deg, rgba(34, 211, 238, 0.1), rgba(167, 139, 250, 0.1)); border: 1px solid rgba(148, 163, 184, 0.2); border-radius: 16px; padding: 40px; text-align: center;">
          <h1 style="font-size: 32px; font-weight: 700; margin: 0 0 16px 0; color: ${BRAND_COLORS.textPrimary};">
            ${content.heading}
          </h1>
          <p style="font-size: 16px; line-height: 1.6; color: ${BRAND_COLORS.textSecondary}; margin: 0 0 32px 0;">
            ${content.body}
          </p>
          <a href="https://besync.app" style="${buttonStyle}">
            ${content.cta}
          </a>
        </div>

        <!-- Footer -->
        <div style="${footerStyle}">
          <p style="margin: 0 0 8px 0;">${content.footer}</p>
          <p style="margin: 0;">
            <a href="https://besync.app/privacy" style="color: ${BRAND_COLORS.textSecondary};">Privacy</a> ·
            <a href="https://besync.app" style="color: ${BRAND_COLORS.textSecondary};">besync.app</a>
          </p>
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

// ============================================================================
// CONTACT NOTIFICATION TEMPLATES
// ============================================================================

/**
 * Generate contact form notification email HTML for admin
 */
export function getContactNotificationHtml(
  data: ContactNotificationData
): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>New Contact Form Submission</title>
</head>
<body style="${baseStyles} margin: 0; padding: 0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
    <tr>
      <td>
        <!-- Logo -->
        <div style="text-align: center; margin-bottom: 32px;">
          <span style="font-size: 28px; font-weight: 700; background: linear-gradient(135deg, ${BRAND_COLORS.bioCyan}, ${BRAND_COLORS.electricViolet}); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">BeSync</span>
        </div>

        <!-- Header -->
        <div style="text-align: center; margin-bottom: 24px;">
          <span style="font-size: 24px; font-weight: 700; color: ${BRAND_COLORS.textPrimary};">📬 New Contact Form Submission</span>
          <div style="margin-bottom: 20px;"></div>
          <span style="display: inline-block; padding: 6px 12px; background: linear-gradient(135deg, ${BRAND_COLORS.bioCyan}, ${BRAND_COLORS.electricViolet}); border-radius: 6px; font-size: 12px; font-weight: 600; text-transform: uppercase; color: ${BRAND_COLORS.darkBg};">
            ${data.subject}
          </span>
        </div>

        <!-- Content Card -->
        <div style="background: ${BRAND_COLORS.cardBg}; border: 1px solid #1e293b; border-radius: 12px; padding: 24px;">
          <!-- Sender Info -->
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px;">
            <tr>
              <td style="padding: 12px 0; border-bottom: 1px solid #1e293b;">
                <span style="color: ${BRAND_COLORS.textSecondary}; font-size: 12px; text-transform: uppercase;">From</span><br>
                <span style="color: ${BRAND_COLORS.textPrimary}; font-weight: 500;">${data.name}</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 12px 0; border-bottom: 1px solid #1e293b;">
                <span style="color: ${BRAND_COLORS.textSecondary}; font-size: 12px; text-transform: uppercase;">Email</span><br>
                <a href="mailto:${data.email}" style="color: ${BRAND_COLORS.bioCyan}; text-decoration: none;">${data.email}</a>
              </td>
            </tr>
            <tr>
              <td style="padding: 12px 0; border-bottom: 1px solid #1e293b;">
                <span style="color: ${BRAND_COLORS.textSecondary}; font-size: 12px; text-transform: uppercase;">Time</span><br>
                <span style="color: ${BRAND_COLORS.textPrimary}; font-size: 14px;">${data.timestamp}</span>
              </td>
            </tr>
          </table>

          <!-- Message -->
          <div style="margin-top: 20px;">
            <span style="color: ${BRAND_COLORS.textSecondary}; font-size: 12px; text-transform: uppercase;">Message</span>
            <div style="margin-top: 8px; padding: 16px; background: ${BRAND_COLORS.darkBg}; border-radius: 8px; color: ${BRAND_COLORS.textPrimary}; line-height: 1.6; white-space: pre-wrap;">${data.message}</div>
          </div>
        </div>

        <!-- Quick Actions -->
        <div style="margin-top: 24px; text-align: center;">
          <a href="mailto:${data.email}?subject=Re: General Inquiry" style="${buttonStyle}">
            ↩ Reply to ${data.name}
          </a>
        </div>

        <!-- Footer -->
        <div style="${footerStyle}">
          <p style="margin: 0;">BeSync Admin Notification</p>
          <a href="https://console.firebase.google.com" style="color: ${BRAND_COLORS.textSecondary};">View in Firebase</a>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>
`.trim()
}

/**
 * Get contact notification email subject
 */
export function getContactNotificationSubject(
  data: ContactNotificationData
): string {
  return `[BeSync Contact] ${data.subject} from ${data.name}`
}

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
 * Generate already-registered reminder email HTML
 */
export function getAlreadyRegisteredEmailHtml(locale: SupportedLocale): string {
  const content = alreadyRegisteredTemplates[locale] ?? alreadyRegisteredTemplates.en

  return `
<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${content.subject}</title>
</head>
<body style="${baseStyles} margin: 0; padding: 0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
    <tr>
      <td>
        <!-- Logo -->
        <div style="text-align: center; margin-bottom: 32px;">
          <span style="font-size: 28px; font-weight: 700; background: linear-gradient(135deg, ${BRAND_COLORS.bioCyan}, ${BRAND_COLORS.electricViolet}); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">BeSync</span>
        </div>

        <!-- Main Content -->
        <div style="background: linear-gradient(135deg, rgba(34, 211, 238, 0.1), rgba(167, 139, 250, 0.1)); border: 1px solid rgba(148, 163, 184, 0.2); border-radius: 16px; padding: 40px; text-align: center;">
          <h1 style="font-size: 32px; font-weight: 700; margin: 0 0 16px 0; color: ${BRAND_COLORS.textPrimary};">
            ${content.heading}
          </h1>
          <p style="font-size: 16px; line-height: 1.6; color: ${BRAND_COLORS.textSecondary}; margin: 0 0 32px 0;">
            ${content.body}
          </p>
          <a href="https://besync.app" style="${buttonStyle}">
            ${content.cta}
          </a>
        </div>

        <!-- Footer -->
        <div style="${footerStyle}">
          <p style="margin: 0 0 8px 0;">${content.footer}</p>
          <p style="margin: 0;">
            <a href="https://besync.app/privacy" style="color: ${BRAND_COLORS.textSecondary};">Privacy</a> ·
            <a href="https://besync.app" style="color: ${BRAND_COLORS.textSecondary};">besync.app</a>
          </p>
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
