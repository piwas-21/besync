import type { SupportedLocale } from './types'
import { BRAND_COLORS, SOCIAL_LINKS } from './brand'
import { unsubscribeContent } from './content'

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Generate invisible preheader text for email clients
 * This shows in the preview pane next to the subject line
 */
export function getPreheaderHtml(text: string): string {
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
    a = ((a << 5) - a) + (b.codePointAt(0) ?? 0)
    return a & a
  }, 0)
  return Math.abs(hash).toString(36)
}

/**
 * Generate unsubscribe URL
 */
export function getUnsubscribeUrl(email: string): string {
  const token = generateUnsubscribeToken(email)
  return `https://besync.app/unsubscribe?email=${encodeURIComponent(email)}&token=${token}`
}

/**
 * Generate unsubscribe footer HTML
 */
export function getUnsubscribeHtml(email: string, locale: SupportedLocale): string {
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
 * Generate social media text links footer (no images for email compatibility)
 */
export function getSocialIconsHtml(): string {
  return `
    <div style="margin: 24px 0;">
      <a href="${SOCIAL_LINKS.instagram}" style="display: inline-block; padding: 8px 16px; margin: 0 4px; color: ${BRAND_COLORS.textSecondary}; text-decoration: none; font-size: 13px; border: 1px solid #334155; border-radius: 20px;" title="Instagram">
        📷 Instagram
      </a>
      <a href="${SOCIAL_LINKS.twitter}" style="display: inline-block; padding: 8px 16px; margin: 0 4px; color: ${BRAND_COLORS.textSecondary}; text-decoration: none; font-size: 13px; border: 1px solid #334155; border-radius: 20px;" title="X">
        𝕏 Twitter
      </a>
      <a href="${SOCIAL_LINKS.tiktok}" style="display: inline-block; padding: 8px 16px; margin: 0 4px; color: ${BRAND_COLORS.textSecondary}; text-decoration: none; font-size: 13px; border: 1px solid #334155; border-radius: 20px;" title="TikTok">
        🎵 TikTok
      </a>
    </div>
  `
}

/**
 * Generate logo HTML (text-based for email compatibility)
 */
export function getLogoHtml(): string {
  return `
    <div style="text-align: center; margin-bottom: 32px;">
      <span style="font-size: 28px; font-weight: 700; color: ${BRAND_COLORS.bioCyan};">BeSync</span>
    </div>
  `
}

/**
 * Generate dark mode support styles
 */
export function getDarkModeStyles(): string {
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
