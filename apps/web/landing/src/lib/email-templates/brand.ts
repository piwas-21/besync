/** Brand colors, social links and inline style strings shared by all email templates. */

// Note: Email assets hosted at /email-assets/ for future image support if needed

// ============================================================================
// BRAND COLORS & STYLES
// ============================================================================

export const BRAND_COLORS = {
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

// Social media links - using "besync.app" as username across all platforms
export const SOCIAL_LINKS = {
  instagram: 'https://instagram.com/besync.app',
  twitter: 'https://x.com/BeSyncApp',
  tiktok: 'https://tiktok.com/@besync.app',
}

// ============================================================================
// COMMON STYLES
// ============================================================================

export const baseStyles = `
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  background-color: ${BRAND_COLORS.darkBg};
  color: ${BRAND_COLORS.textPrimary};
`

export const buttonStyle = `
  display: inline-block;
  padding: 14px 32px;
  background: linear-gradient(135deg, ${BRAND_COLORS.bioCyan}, ${BRAND_COLORS.electricViolet});
  color: ${BRAND_COLORS.darkBg};
  text-decoration: none;
  border-radius: 8px;
  font-weight: 600;
  font-size: 16px;
`

export const secondaryButtonStyle = `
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

export const footerStyle = `
  margin-top: 40px;
  padding-top: 24px;
  border-top: 1px solid #1e293b;
  text-align: center;
  color: ${BRAND_COLORS.textSecondary};
  font-size: 12px;
`
