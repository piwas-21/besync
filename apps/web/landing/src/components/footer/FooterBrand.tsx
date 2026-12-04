import { useTranslation } from 'react-i18next'
import { SocialLinkList } from '../icons/SocialLinks'
import styles from '../Footer.module.css'

/** Placeholder QR code drawing for the app download card. */
function QrCode() {
  return (
    <svg viewBox="0 0 100 100" className={styles.qrCodeSvg} aria-hidden="true">
      <rect fill="white" width="100" height="100" rx="4" />
      <path fill="black" d="M10,10h30v30h-30zM15,15h20v20h-20zM20,20h10v10h-10z" />
      <path fill="black" d="M60,10h30v30h-30zM65,15h20v20h-20zM70,20h10v10h-10z" />
      <path fill="black" d="M10,60h30v30h-30zM15,65h20v20h-20zM20,70h10v10h-10z" />
      <path fill="black" d="M45,10h5v5h-5zM50,15h5v5h-5zM45,20h5v5h-5zM55,10h5v5h-5z" />
      <path fill="black" d="M45,45h10v10h-10zM60,45h10v10h-10zM75,45h10v10h-10z" />
      <path fill="black" d="M45,60h5v5h-5zM55,65h5v5h-5zM65,60h5v10h-5zM75,70h15v5h-15z" />
      <path fill="black" d="M60,80h10v10h-10zM75,75h15v5h-15zM80,85h10v5h-10z" />
    </svg>
  )
}

/** Footer brand column: name, launch status, social links and the QR card. */
export default function FooterBrand() {
  const { t } = useTranslation(['landing', 'common'])

  return (
    <div className={styles.brandColumn}>
      {/* Brand Name - Gradient */}
      <span className={styles.brandName}>BeSync</span>

      {/* Status Badge - Under BeSync, gradient text, pulse wave dot */}
      <div className={styles.statusBadge}>
        <span className={styles.statusDotWrapper}>
          <span className={styles.statusDot} />
          <span className={styles.statusWave} />
          <span className={styles.statusWave2} />
        </span>
        <span className={styles.statusText}>
          {t('footer.status', 'Launching Soon')}
        </span>
      </div>

      {/* Social Icons - Below Launching Soon */}
      <div className={styles.brandSocialRow}>
        <SocialLinkList linkClassName={styles.brandSocialLink} iconClassName={styles.socialIcon} />
      </div>

      {/* QR Code Section - Bumble style large card */}
      <div className={styles.qrSection}>
        <div className={styles.qrCode}>
          <QrCode />
        </div>
        <span className={styles.qrLabel}>
          {t('footer.qr.label', 'Scan the QR code to get the BeSync app')}
        </span>
      </div>
    </div>
  )
}
