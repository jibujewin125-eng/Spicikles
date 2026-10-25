import type { Metadata } from "next";
import { LegalHeader, LegalProse } from "@/components/legal/LegalProse";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";

export const metadata: Metadata = {
  title: "Privacy Policy | Spicikles",
  description:
    "How Spicikles collects, uses, stores, and protects your personal data.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <LegalHeader title="Privacy Policy" date="Last updated: October 23, 2026 · Effective: October 23, 2026 · Version: 1.1" />

      <LegalProse>
        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>1. Who We Are</h2>
          <p>
            Spicikles is a marketplace connecting farmers, traders, and buyers in
            the spice industry. We are operated by JForge labs, a
            Private Limited Company registered in India.
          </p>
          <p>
            If you have questions about this policy or how we handle your data,
            contact us at{" "}
            <a href="mailto:privacy@spicikles.com">privacy@spicikles.com</a> or{" "}
            <a href="mailto:support@spicikles.com">support@spicikles.com</a>.
          </p>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>2. What Data We Collect</h2>
          <p>
            We only collect data that is necessary to provide and improve the
            Spicikles marketplace. Here is exactly what we collect and when:
          </p>

          <h3>2.1 Account Data (at signup)</h3>
          <ul>
            <li>
              <strong>Email address</strong> — required, used for login,
              communication, and account recovery
            </li>
            <li>
              <strong>Password</strong> — required, stored as a bcrypt hash.
              We never store your password in plain text.
            </li>
            <li>
              <strong>Name</strong> — optional, used to personalise your
              profile
            </li>
            <li>
              <strong>Role</strong> — farmer or trader, determines your
              platform experience
            </li>
          </ul>

          <h3>2.2 Trader Profile Data</h3>
          <p>If you register as a trader, you may also provide:</p>
          <ul>
            <li>Store name</li>
            <li>Business type</li>
            <li>Zone and address</li>
            <li>
              A map pin (optional, for map-based discovery) — shown to other
              users rounded to roughly 100 metres — or a city-level area you
              type in yourself (see 2.7)
            </li>
          </ul>

          <h3>2.3 Transaction Data</h3>
          <p>When you record a transaction in the platform:</p>
          <ul>
            <li>Commodity, quantity (kg), price per kg</li>
            <li>Trader name, sale date, and optional notes</li>
          </ul>

          <h3>2.4 Message Data</h3>
          <p>
            When you communicate with other users through Spicikles, we store:
          </p>
          <ul>
            <li>Sender ID, receiver ID, message content, and timestamp</li>
          </ul>
          <p>
            Messages are stored to enable the messaging feature. We do not read
            or analyse message content for advertising or profiling purposes.
          </p>

          <h3>2.5 File Uploads</h3>
          <p>
            If you upload product photos (for example, in bids), we store the
            image files. Accepted formats: JPEG, PNG, WebP, GIF. Maximum size:
            5 MB per file.
          </p>

          <h3>2.6 Session and Security Data</h3>
          <p>When you log in, we store:</p>
          <ul>
            <li>IP address</li>
            <li>Device information</li>
            <li>
              These are recorded in an active sessions table to support
              security features like two-factor authentication and session
              management.
            </li>
          </ul>

          <h3>2.7 Trader Location — City-Level (traders)</h3>
          <p>
            How your buying location appears on the trader map is your choice.
            Besides a precise map pin, you can set a city-level location by
            typing the name of the city:
          </p>
          <ul>
            <li>
              <strong>What you provide:</strong> the name of a city (for
              example, &ldquo;Kottayam&rdquo;) and, optionally, a short
              landmark note in your own words, such as &ldquo;about 4 km from
              Kottayam railway station&rdquo;. With this option you never
              submit map coordinates — only text.
            </li>
            <li>
              <strong>What we store:</strong> the canonical city, state and
              country resolved by a geocoding lookup, a coarse area point
              rounded to about a square kilometre, your landmark note, and
              when you last changed it. If you previously placed a precise
              pin, it is permanently replaced when you switch to city-level —
              no fine coordinates remain on our servers.
            </li>
            <li>
              <strong>What other users see:</strong> your city and state, your
              landmark note, and an approximate area marker on the map — never
              a street-level position. The map is only available to signed-in
              users.
            </li>
            <li>
              <strong>Your controls:</strong> update your location at any
              time, or remove it completely — removal deletes all stored
              location data. The privacy switches in{" "}
              <Link href="/settings">Settings</Link> apply here too:
              &ldquo;profile discoverable&rdquo; off removes you from the map
              entirely, and &ldquo;show approximate location&rdquo; off
              removes the map position while keeping any place name you chose
              to show.
            </li>
            <li>
              <strong>Third parties:</strong> the city name you type is sent
              to the free geocoding service run by the OpenStreetMap
              Foundation (Nominatim) to translate it into an area. The lookup
              does not carry your account details.
            </li>
            <li>
              <strong>Retention:</strong> kept until you change it, remove it,
              or delete your account — whichever happens first.
            </li>
          </ul>
          <p>
            Spicikles is intended only for users aged 18 and over (see our{" "}
            <Link href="/legal/age-policy">Age Policy</Link>). If you believe
            a child&apos;s location has been shared, contact us immediately at{" "}
            <strong>privacy@spicikles.com</strong> and we will remove it.
          </p>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>3. What We Do NOT Collect</h2>
          <ul>
            <li>
              <strong>Phone number</strong> — we do not collect, store, or
              verify phone numbers
            </li>
            <li>
              <strong>Precise location for farmers</strong> — approximate
              browser geolocation is cached temporarily in your browser and is
              never sent to our servers
            </li>
            <li>
              <strong>Precise locations for city-level traders</strong> — when
              a trader types their city, we store a roughly-one-kilometre area
              point and permanently replace any earlier precise pin
            </li>
            <li>
              <strong>Payment information</strong> — Spicikles does not process
              payments. No credit card numbers, UPI IDs, or banking details
              are collected
            </li>
            <li>
              <strong>Biometric data</strong> — we do not collect fingerprints,
              facial recognition, or any biometric identifiers
            </li>
          </ul>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>4. How We Use Your Data</h2>
          <p>We use the data we collect to:</p>
          <ul>
            <li>Provide and maintain the Spicikles marketplace</li>
            <li>Authenticate your account and manage sessions</li>
            <li>Enable messaging between farmers and traders</li>
            <li>
              Display your profile to other users (subject to your privacy
              settings)
            </li>
            <li>
              Generate market insights using AI (see Section 8)
            </li>
            <li>Detect and prevent fraud, abuse, and security incidents</li>
            <li>
              Communicate important platform updates and respond to support
              requests
            </li>
          </ul>
          <p>
            We do <strong>not</strong> use your data for targeted advertising,
            marketing, or sell it to third parties.
          </p>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>5. Legal Basis for Processing</h2>
          <p>We process your data under these legal bases:</p>
          <ul>
            <li>
              <strong>Contract performance</strong> — processing is necessary
              to provide the Spicikles service you signed up for
            </li>
            <li>
              <strong>Legitimate interest</strong> — for security monitoring,
              fraud prevention, and platform improvement
            </li>
            <li>
              <strong>Consent</strong> — for optional features like
              geolocation and discoverability settings
            </li>
          </ul>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>6. Cookies and Local Storage</h2>
          <p>Spicikles uses a minimal number of cookies and storage mechanisms:</p>
          <ul>
            <li>
              <strong>access_token</strong> — HttpOnly cookie, expires in 30
              minutes. Used to authenticate API requests.
            </li>
            <li>
              <strong>refresh_token</strong> — HttpOnly cookie, expires in 7
              days. Used to obtain new access tokens.
            </li>
            <li>
              <strong>theme</strong> — localStorage key. Stores your UI theme
              preference (light/dark). Contains no personal data.
            </li>
            <li>
              <strong>geolocation</strong> — sessionStorage key. Temporarily
              caches approximate browser location for map features. Not
              persisted server-side.
            </li>
          </ul>
          <p>
            We do <strong>not</strong> use analytics scripts, advertising
            pixels, or marketing cookies. For full details see our{" "}
            <Link href="/legal/cookies">Cookie Policy</Link>.
          </p>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>7. Authentication and Security</h2>
          <ul>
            <li>
              Passwords are hashed with bcrypt before storage. We cannot
              recover or view your plain-text password.
            </li>
            <li>
              We support two-factor authentication (2FA) using TOTP-based
              authenticator apps, with backup codes for account recovery.
            </li>
            <li>
              Session tokens are stored in HttpOnly, Secure cookies to
              protect against cross-site scripting (XSS) attacks.
            </li>
            <li>
              We track active sessions (IP address, device info) so you can
              review and revoke access from unknown devices.
            </li>
          </ul>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>8. AI and Automated Processing</h2>
          <p>
            Spicikles uses OpenRouter to provide market insights and
            recommendations. When AI features are used:
          </p>
          <ul>
            <li>
              No personally identifiable information (PII) is sent to the AI
              service
            </li>
            <li>
              Only aggregated, anonymised market data is processed
            </li>
            <li>
              AI-generated insights are provided as suggestions and do not
              constitute financial or trading advice
            </li>
          </ul>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>9. Web Scraping</h2>
          <p>
            Spicikles scrapes publicly available spice market prices to provide
            live rate data. This process:
          </p>
          <ul>
            <li>
              Collects only publicly available commodity prices from market
              websites
            </li>
            <li>
              Does not collect, store, or process any personal data
            </li>
            <li>
              Scraping error logs are retained for 90 days, then permanently
              deleted
            </li>
          </ul>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>10. Email Communications</h2>
          <p>
            We use SendGrid to send email. Currently, emails are sent only for
            administrative purposes such as admin alerts. Spicikles does{" "}
            <strong>not</strong> send marketing emails or promotional content
            to users.
          </p>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>11. Data Storage and Infrastructure</h2>
          <ul>
            <li>
              All data is stored in Supabase PostgreSQL, hosted on AWS in the
              ap-southeast-2 (Sydney) region
            </li>
            <li>
              Data is encrypted at rest and in transit (TLS)
            </li>
            <li>
              We do not use third-party analytics providers (no Google
              Analytics, Mixpanel, or similar)
            </li>
          </ul>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>12. Data Sharing</h2>
          <p>We do not sell your personal data. We may share data only:</p>
          <ul>
            <li>
              <strong>Within the platform</strong> — your profile information
              is visible to other users based on your privacy settings
            </li>
            <li>
              <strong>With service providers</strong> — Supabase (hosting),
              OpenRouter (AI, no PII), SendGrid (email, admin only). These
              providers are contractually bound to protect your data.
            </li>
            <li>
              <strong>When required by law</strong> — in response to valid
              legal process or to protect the rights and safety of Spicikles and
              its users
            </li>
          </ul>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>13. Your Privacy Controls</h2>
          <p>
            Spicikles gives you direct control over your privacy through the
            settings page:
          </p>
          <ul>
            <li>
              <strong>Profile discoverable</strong> — controls whether your
              profile appears in search results and trader discovery
            </li>
            <li>
              <strong>Show approximate location</strong> — controls whether
              your approximate location is shown on the map
            </li>
            <li>
              <strong>Contact permissions</strong> — controls whether other
              users can message you directly
            </li>
          </ul>
          <p>
            You can update these settings at any time in your account settings.
          </p>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>14. Data Retention</h2>
          <ul>
            <li>
              <strong>Account data</strong> — retained while your account is
              active
            </li>
            <li>
              <strong>Transaction data</strong> — retained as part of your
              account history
            </li>
            <li>
              <strong>Messages</strong> — retained to enable the messaging
              feature
            </li>
            <li>
              <strong>Scrape error logs</strong> — permanently deleted after
              90 days
            </li>
            <li>
              <strong>Active sessions</strong> — cleared when you log out or
              when sessions expire
            </li>
          </ul>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>15. Account Deletion and Data Anonymisation</h2>
          <p>
            You can delete your account at any time from your account settings
            or by contacting us. When you delete your account:
          </p>
          <ul>
            <li>
              Your email is replaced with <code>deleted@deleted.local</code> —
              your account becomes fully anonymised
            </li>
            <li>
              Your name, profile data, and any other personally identifying
              information are removed
            </li>
            <li>
              Transaction records may be retained in anonymised form for
              marketplace integrity
            </li>
            <li>
              Messages may remain visible to other participants but are no
              longer linked to your identity
            </li>
          </ul>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>16. Your Rights</h2>
          <p>Depending on your jurisdiction, you have the right to:</p>
          <ul>
            <li>
              <strong>Access</strong> — request a copy of all personal data we
              hold about you
            </li>
            <li>
              <strong>Correction</strong> — request correction of inaccurate
              data
            </li>
            <li>
              <strong>Deletion</strong> — request permanent deletion of your
              data
            </li>
            <li>
              <strong>Portability</strong> — request your data in a structured,
              machine-readable format
            </li>
            <li>
              <strong>Objection</strong> — object to processing based on
              legitimate interests
            </li>
          </ul>
          <p>
            To exercise any of these rights, contact us at{" "}
            <a href="mailto:privacy@spicikles.com">privacy@spicikles.com</a>. We will
            respond within 30 days.
          </p>
          <p>
            For more details see our{" "}
            <Link href="/legal/data-rights">Data Rights</Link> page.
          </p>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>17. Children&apos;s Privacy</h2>
          <p>
            Spicikles is not intended for users under the age of 18. We do not
            knowingly collect data from children. If we learn that a child has
            provided us with personal data, we will delete it promptly. See
            our <Link href="/legal/age-policy">Age &amp; Safety</Link> policy for
            more information.
          </p>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>18. Changes to This Policy</h2>
          <p>
            We may update this Privacy Policy from time to time. We will
            notify you of material changes by email and
            in-app notification. The latest version will always be
            available at this page with an updated &ldquo;Last updated&rdquo; date.
          </p>
        </section>

        {/* ------------------------------------------------------------------ */}
        <section>
          <h2>19. Contact Us</h2>
          <p>
            For privacy-related questions, data requests, or complaints,
            please contact:
          </p>
          <ul>
            <li>
              <strong>Privacy enquiries:</strong>{" "}
              <a href="mailto:privacy@spicikles.com">privacy@spicikles.com</a>
            </li>
            <li>
              <strong>General support:</strong>{" "}
              <a href="mailto:support@spicikles.com">support@spicikles.com</a>
            </li>
          </ul>
          <p>
            If you are not satisfied with our response, you may have the right
            to lodge a complaint with a data protection authority in your
            jurisdiction.
          </p>
        </section>
      </LegalProse>
    </main>
  );
}
