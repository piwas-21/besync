/**
 * BeSync Email Templates — Phase 3 Premium
 * Enterprise-grade, multilingual email templates with compliance features
 */

// ============================================================================
// TYPES & CONFIGURATION
// ============================================================================

export type SupportedLocale = 'en' | 'nl' | 'tr' | 'fr' | 'de' | 'es'

export interface ContactNotificationData {
  name: string
  email: string
  subject: string
  message: string
  timestamp: string
}

export interface EmailConfig {
  email: string
  locale: SupportedLocale
}

// Email assets base URL (hosted on besync.app)
const ASSETS_BASE = 'https://besync.app/email-assets'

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
  // Light mode alternatives for dark mode support
  lightBg: '#ffffff',
  lightCardBg: '#f8fafc',
  lightTextPrimary: '#020617',
  lightTextSecondary: '#475569',
}

// Social media links
const SOCIAL_LINKS = {
  instagram: 'https://instagram.com/besync.app',
  twitter: 'https://twitter.com/besyncapp',
  tiktok: 'https://tiktok.com/@besync.app',
}

// ============================================================================
// COMMON STYLES
// ============================================================================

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

const secondaryButtonStyle = `
  display: inline-block;
  padding: 10px 20px;
  background: transparent;
  color: ${BRAND_COLORS.textSecondary};
  text-decoration: none;
  border: 1px solid ${BRAND_COLORS.textSecondary};
  border-radius: 6px;
  font-weight: 500;
  font-size: 14px;
`

const footerStyle = `
  margin-top: 40px;
  padding-top: 24px;
  border-top: 1px solid #1e293b;
  text-align: center;
  color: ${BRAND_COLORS.textSecondary};
  font-size: 12px;
`

const socialIconStyle = `
  display: inline-block;
  width: 32px;
  height: 32px;
  margin: 0 8px;
  opacity: 0.7;
`

// ============================================================================
// PREHEADER TEXT (Email Preview Optimization)
// ============================================================================

interface PreheaderContent {
  waitlist: Record<SupportedLocale, string>
  alreadyRegistered: Record<SupportedLocale, string>
  contact: string
}

const preheaderTexts: PreheaderContent = {
  waitlist: {
    en: "You're officially on the BeSync waitlist! We'll notify you when we launch.",
    nl: "Je staat officieel op de BeSync wachtlijst! We laten je weten wanneer we lanceren.",
    tr: "BeSync bekleme listesine resmi olarak katıldınız! Lansman olduğunda size haber vereceğiz.",
    fr: "Vous êtes officiellement sur la liste d'attente BeSync ! Nous vous préviendrons au lancement.",
    de: "Du bist offiziell auf der BeSync Warteliste! Wir benachrichtigen dich beim Launch.",
    es: "¡Estás oficialmente en la lista de espera de BeSync! Te avisaremos cuando lancemos.",
  },
  alreadyRegistered: {
    en: "Good news — you're already on our waitlist! No action needed.",
    nl: "Goed nieuws — je staat al op onze wachtlijst! Geen actie nodig.",
    tr: "İyi haber — zaten bekleme listemizdesiniz! Herhangi bir işlem gerekmez.",
    fr: "Bonne nouvelle — vous êtes déjà sur notre liste ! Aucune action requise.",
    de: "Gute Nachrichten — du bist bereits auf unserer Warteliste! Keine Aktion erforderlich.",
    es: "¡Buenas noticias — ya estás en nuestra lista! No se requiere acción.",
  },
  contact: "New contact form submission received — check details inside.",
}

// ============================================================================
// UNSUBSCRIBE CONTENT (GDPR/CAN-SPAM Compliance)
// ============================================================================

interface UnsubscribeContent {
  text: Record<SupportedLocale, string>
  linkText: Record<SupportedLocale, string>
}

const unsubscribeContent: UnsubscribeContent = {
  text: {
    en: "Don't want to receive these emails?",
    nl: "Wil je deze e-mails niet meer ontvangen?",
    tr: "Bu e-postaları almak istemiyor musunuz?",
    fr: "Vous ne voulez plus recevoir ces emails ?",
    de: "Möchtest du diese E-Mails nicht mehr erhalten?",
    es: "¿No quieres recibir estos correos?",
  },
  linkText: {
    en: "Unsubscribe",
    nl: "Uitschrijven",
    tr: "Abonelikten çık",
    fr: "Se désabonner",
    de: "Abmelden",
    es: "Cancelar suscripción",
  },
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Generate invisible preheader text for email clients
 * This shows in the preview pane next to the subject line
 */
function getPreheaderHtml(text: string): string {
  return `
    <!-- Preheader Text (shows in email preview) -->
    <div style="display: none; max-height: 0; overflow: hidden; mso-hide: all;">
      ${text}
    </div>
    <!-- End Preheader -->
    <!-- Preheader spacer for Outlook -->
    <div style="display: none; max-height: 0; overflow: hidden; mso-hide: all;">
      &nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
    </div>
  `
}

/**
 * Generate simple hash for unsubscribe token
 * In production, use proper cryptographic signing
 */
function generateUnsubscribeToken(email: string): string {
  // Simple hash - in production use HMAC with secret
  const hash = email.split('').reduce((a, b) => {
    a = ((a << 5) - a) + b.charCodeAt(0)
    return a & a
  }, 0)
  return Math.abs(hash).toString(36)
}

/**
 * Generate unsubscribe URL
 */
function getUnsubscribeUrl(email: string): string {
  const token = generateUnsubscribeToken(email)
  return `https://besync.app/unsubscribe?email=${encodeURIComponent(email)}&token=${token}`
}

/**
 * Generate unsubscribe footer HTML
 */
function getUnsubscribeHtml(email: string, locale: SupportedLocale): string {
  const unsubscribeUrl = getUnsubscribeUrl(email)
  return `
    <p style="margin: 16px 0 0 0; font-size: 11px; color: #475569;">
      ${unsubscribeContent.text[locale] ?? unsubscribeContent.text.en}
      <a href="${unsubscribeUrl}" style="color: #64748b; text-decoration: underline;">
        ${unsubscribeContent.linkText[locale] ?? unsubscribeContent.linkText.en}
      </a>
    </p>
  `
}

/**
 * Generate social media icons footer
 */
function getSocialIconsHtml(): string {
  return `
    <div style="margin: 24px 0;">
      <a href="${SOCIAL_LINKS.instagram}" style="${socialIconStyle}" title="Instagram">
        <img src="${ASSETS_BASE}/social-instagram.png" alt="Instagram" width="32" height="32" style="display: block; border: 0;" />
      </a>
      <a href="${SOCIAL_LINKS.twitter}" style="${socialIconStyle}" title="Twitter">
        <img src="${ASSETS_BASE}/social-twitter.png" alt="Twitter" width="32" height="32" style="display: block; border: 0;" />
      </a>
      <a href="${SOCIAL_LINKS.tiktok}" style="${socialIconStyle}" title="TikTok">
        <img src="${ASSETS_BASE}/social-tiktok.png" alt="TikTok" width="32" height="32" style="display: block; border: 0;" />
      </a>
    </div>
  `
}

/**
 * Generate logo HTML (uses hosted image with fallback)
 */
function getLogoHtml(): string {
  return `
    <div style="text-align: center; margin-bottom: 32px;">
      <!--[if mso]>
      <table role="presentation" align="center"><tr><td>
      <![endif]-->
      <img src="${ASSETS_BASE}/logo.png" alt="BeSync" width="120" height="32" style="display: block; margin: 0 auto; max-width: 120px; height: auto;" />
      <!--[if mso]>
      </td></tr></table>
      <![endif]-->
      <!-- Fallback for image-blocked clients -->
      <div style="display: none; mso-hide: all;">
        <span style="font-size: 28px; font-weight: 700; background: linear-gradient(135deg, ${BRAND_COLORS.bioCyan}, ${BRAND_COLORS.electricViolet}); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">BeSync</span>
      </div>
    </div>
  `
}

/**
 * Generate dark mode support styles
 */
function getDarkModeStyles(): string {
  return `
    <style>
      @media (prefers-color-scheme: light) {
        .email-body { background-color: ${BRAND_COLORS.lightBg} !important; }
        .email-card { background: linear-gradient(135deg, rgba(34, 211, 238, 0.05), rgba(167, 139, 250, 0.05)) !important; border-color: rgba(148, 163, 184, 0.3) !important; }
        .email-heading { color: ${BRAND_COLORS.lightTextPrimary} !important; }
        .email-text { color: ${BRAND_COLORS.lightTextSecondary} !important; }
      }
      /* MSO (Outlook) specific */
      [data-ogsc] .email-body { background-color: ${BRAND_COLORS.darkBg} !important; }
    </style>
  `
}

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
          
          <p class="email-text" style="margin: 0 0 8px 0;">${content.footer}</p>
          <p style="margin: 0;">
            <a href="https://besync.app/privacy" style="color: ${BRAND_COLORS.textSecondary};">Privacy</a> ·
            <a href="https://besync.app" style="color: ${BRAND_COLORS.textSecondary};">besync.app</a>
          </p>
          
          <!-- Unsubscribe Link (GDPR/CAN-SPAM) -->
          ${safeEmail ? getUnsubscribeHtml(safeEmail, locale) : ''}
          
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

// ============================================================================
// CONTACT NOTIFICATION TEMPLATES
// ============================================================================

/**
 * Generate contact form notification email HTML for admin — Premium Version
 */
export function getContactNotificationHtml(
  data: ContactNotificationData
): string {
  return `
<!DOCTYPE html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <title>New Contact Form Submission</title>
  ${getDarkModeStyles()}
</head>
<body class="email-body" style="${baseStyles} margin: 0; padding: 0;">
  ${getPreheaderHtml(preheaderTexts.contact)}
  
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
    <tr>
      <td>
        <!-- Logo -->
        ${getLogoHtml()}

        <!-- Header -->
        <div style="text-align: center; margin-bottom: 24px;">
          <span class="email-heading" style="font-size: 24px; font-weight: 700; color: ${BRAND_COLORS.textPrimary};">📬 New Contact Form Submission</span>
          <div style="margin-bottom: 20px;"></div>
          <span style="display: inline-block; padding: 6px 12px; background: linear-gradient(135deg, ${BRAND_COLORS.bioCyan}, ${BRAND_COLORS.electricViolet}); border-radius: 6px; font-size: 12px; font-weight: 600; text-transform: uppercase; color: ${BRAND_COLORS.darkBg};">
            ${data.subject}
          </span>
        </div>

        <!-- Content Card -->
        <div class="email-card" style="background: ${BRAND_COLORS.cardBg}; border: 1px solid #1e293b; border-radius: 12px; padding: 24px;">
          <!-- Sender Info -->
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px;">
            <tr>
              <td style="padding: 12px 0; border-bottom: 1px solid #1e293b;">
                <span style="color: ${BRAND_COLORS.textSecondary}; font-size: 12px; text-transform: uppercase;">From</span><br>
                <span class="email-heading" style="color: ${BRAND_COLORS.textPrimary}; font-weight: 500;">${data.name}</span>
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
                <span class="email-heading" style="color: ${BRAND_COLORS.textPrimary}; font-size: 14px;">${data.timestamp}</span>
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
          <a href="mailto:${data.email}?subject=Re: ${encodeURIComponent(data.subject)}" style="${buttonStyle}">
            ↩ Reply to ${data.name}
          </a>
          <div style="margin-top: 12px;">
            <a href="https://console.firebase.google.com" style="${secondaryButtonStyle}">
              View in Firebase
            </a>
          </div>
        </div>

        <!-- Footer -->
        <div style="${footerStyle}">
          <p style="margin: 0;">BeSync Admin Notification</p>
          <p style="margin: 8px 0 0 0; color: #475569;">© ${new Date().getFullYear()} BeSync</p>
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
          
          <p class="email-text" style="margin: 0 0 8px 0;">${content.footer}</p>
          <p style="margin: 0;">
            <a href="https://besync.app/privacy" style="color: ${BRAND_COLORS.textSecondary};">Privacy</a> ·
            <a href="https://besync.app" style="color: ${BRAND_COLORS.textSecondary};">besync.app</a>
          </p>
          
          <!-- Unsubscribe Link (GDPR/CAN-SPAM) -->
          ${safeEmail ? getUnsubscribeHtml(safeEmail, locale) : ''}
          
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
