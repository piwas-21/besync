import styles from './LegalPage.module.css'

export default function Cookies() {
  return (
    <div className={styles.page}>
      {/* Content */}
      <main className={styles.main}>
        <div className={styles.container}>
          <header className={styles.header}>
            <h1>Cookie Policy</h1>
            <p className={styles.updated}>Last updated: January 26, 2026</p>
          </header>

          <div className={styles.content}>
            {/* Section 1: Introduction */}
            <section className={styles.section}>
              <h2>1. What Are Cookies?</h2>
              <p>
                Cookies are small text files that are stored on your device (computer, tablet, or mobile) 
                when you visit a website. They are widely used to make websites work more efficiently, 
                provide a better user experience, and give website owners useful information about how 
                their site is being used.
              </p>
              <p>
                At BeSync, we are committed to transparency about how we collect and use data. This 
                Cookie Policy explains what cookies we use, why we use them, and how you can control them.
              </p>
            </section>

            {/* Section 2: Types of Cookies We Use */}
            <section className={styles.section}>
              <h2>2. Types of Cookies We Use</h2>
              
              <h3>2.1 Strictly Necessary Cookies</h3>
              <p>
                These cookies are essential for the website to function properly. They enable core 
                functionality such as security, network management, and accessibility. You cannot 
                opt out of these cookies as the website would not function properly without them.
              </p>
              <ul>
                <li><strong>Session cookies:</strong> Maintain your login state and preferences during your visit</li>
                <li><strong>Security cookies:</strong> Protect against cross-site request forgery (CSRF) attacks</li>
                <li><strong>Load balancing cookies:</strong> Distribute traffic to ensure optimal performance</li>
              </ul>

              <h3>2.2 Functional Cookies</h3>
              <p>
                These cookies enable enhanced functionality and personalization, such as remembering 
                your language preference or theme setting.
              </p>
              <ul>
                <li><strong>Language preference:</strong> Remembers your selected language</li>
                <li><strong>Theme preference:</strong> Remembers your dark/light mode choice</li>
                <li><strong>Scroll position:</strong> Remembers where you were on the page when navigating</li>
              </ul>

              <h3>2.3 Analytics Cookies</h3>
              <p>
                These cookies help us understand how visitors interact with our website by collecting 
                and reporting information anonymously. We use this data to improve our services.
              </p>
              <ul>
                <li><strong>Page views:</strong> Which pages are visited most frequently</li>
                <li><strong>Traffic sources:</strong> How visitors find our website</li>
                <li><strong>User behavior:</strong> How users navigate through the site</li>
              </ul>
              <p>
                <strong>Note:</strong> We prioritize privacy-focused analytics tools and anonymize all 
                data where possible.
              </p>
            </section>

            {/* Section 3: Third-Party Cookies */}
            <section className={styles.section}>
              <h2>3. Third-Party Cookies</h2>
              <p>
                We may use limited third-party services that set their own cookies. These include:
              </p>
              <ul>
                <li><strong>Firebase Analytics:</strong> To understand app usage and improve our services</li>
                <li><strong>Payment processors (Stripe):</strong> To securely process payments</li>
              </ul>
              <p>
                We do not allow advertising cookies or sell your data to third parties. 
                <strong> BeSync is an ad-free platform</strong>.
              </p>
            </section>

            {/* Section 4: Cookie Duration */}
            <section className={styles.section}>
              <h2>4. Cookie Duration</h2>
              <p>Cookies can be either session cookies or persistent cookies:</p>
              <ul>
                <li>
                  <strong>Session cookies:</strong> These are temporary and are deleted when you 
                  close your browser.
                </li>
                <li>
                  <strong>Persistent cookies:</strong> These remain on your device for a set period 
                  or until you manually delete them. Our persistent cookies typically last between 
                  30 days and 1 year.
                </li>
              </ul>
            </section>

            {/* Section 5: Managing Cookies */}
            <section className={styles.section}>
              <h2>5. Managing Your Cookie Preferences</h2>
              <p>
                You have the right to control cookies. Here's how you can manage them:
              </p>
              
              <h3>5.1 Browser Settings</h3>
              <p>
                Most web browsers allow you to control cookies through their settings. You can:
              </p>
              <ul>
                <li>View what cookies are stored on your device</li>
                <li>Delete all or specific cookies</li>
                <li>Block third-party cookies</li>
                <li>Block all cookies (note: this may affect website functionality)</li>
                <li>Clear cookies when you close your browser</li>
              </ul>

              <h3>5.2 Browser-Specific Instructions</h3>
              <ul>
                <li><strong>Chrome:</strong> Settings → Privacy and security → Cookies and other site data</li>
                <li><strong>Firefox:</strong> Settings → Privacy & Security → Cookies and Site Data</li>
                <li><strong>Safari:</strong> Preferences → Privacy → Manage Website Data</li>
                <li><strong>Edge:</strong> Settings → Privacy, search, and services → Cookies and site permissions</li>
              </ul>
            </section>

            {/* Section 6: GDPR Compliance */}
            <section className={styles.section}>
              <h2>6. Your Rights Under GDPR</h2>
              <p>
                If you are located in the European Economic Area (EEA), you have the following rights 
                regarding cookies and the data they collect:
              </p>
              <ul>
                <li><strong>Right to be informed:</strong> You have the right to know what cookies we use and why</li>
                <li><strong>Right to consent:</strong> Non-essential cookies require your consent before being set</li>
                <li><strong>Right to withdraw consent:</strong> You can withdraw consent at any time</li>
                <li><strong>Right to access:</strong> Request information about what data we hold</li>
                <li><strong>Right to erasure:</strong> Request deletion of your data</li>
              </ul>
            </section>

            {/* Section 7: BeSync's Cookie Promise */}
            <section className={styles.section}>
              <h2>7. Our Cookie Promise</h2>
              <p>
                At BeSync, we believe in respecting your privacy. Here's our commitment:
              </p>
              <ul>
                <li>🚫 <strong>No advertising cookies</strong> — We don't serve ads, ever</li>
                <li>🔒 <strong>No tracking across websites</strong> — We don't follow you around the internet</li>
                <li>📊 <strong>Minimal analytics</strong> — Only what we need to improve our service</li>
                <li>🇪🇺 <strong>EU data processing</strong> — Your data stays in Europe</li>
                <li>🎯 <strong>Transparency</strong> — We tell you exactly what cookies we use</li>
              </ul>
            </section>

            {/* Section 8: Updates */}
            <section className={styles.section}>
              <h2>8. Changes to This Policy</h2>
              <p>
                We may update this Cookie Policy from time to time to reflect changes in our practices 
                or for other operational, legal, or regulatory reasons. We will notify you of any 
                material changes by posting the new policy on this page with an updated "Last updated" date.
              </p>
            </section>

            {/* Section 9: Contact */}
            <section className={styles.section}>
              <h2>9. Contact Us</h2>
              <p>
                If you have any questions about our use of cookies or this Cookie Policy, please contact us:
              </p>
              <ul>
                <li><strong>Email:</strong> admin@besync.app</li>
                <li><strong>Subject:</strong> Cookie Policy Inquiry</li>
              </ul>
              <p>
                BeSync B.V.<br />
                Amsterdam, Netherlands 🇳🇱
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  )
}
