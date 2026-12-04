import type { ContactNotificationData } from './types'
import { BRAND_COLORS, baseStyles, buttonStyle, footerStyle, secondaryButtonStyle } from './brand'
import { preheaderTexts } from './content'
import { getDarkModeStyles, getLogoHtml, getPreheaderHtml } from './helpers'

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
${'  '}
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
