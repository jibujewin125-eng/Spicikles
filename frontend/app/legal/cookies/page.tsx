import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cookie & Tracking Policy | iSpice",
  description:
    "How iSpice uses cookies, local storage, and session storage — and what we do not track.",
};

export default function CookiesPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold mb-6">Cookie &amp; Tracking Policy</h1>
      <p className="text-sm text-muted-foreground mb-8">
        Last updated: August 28, 2026
      </p>

      <div className="prose prose-neutral dark:prose-invert max-w-none space-y-8">
        <section>
          <h2>1. Overview</h2>
          <p>
            This policy explains what cookies and similar technologies iSpice
            uses, why we use them, and what we do <strong>not</strong> track.
            We believe in transparency and minimal data collection.
          </p>
        </section>

        <section>
          <h2>2. Cookies We Use</h2>
          <p>
            iSpice uses only two cookies. Both are <strong>HttpOnly</strong>,
            meaning they cannot be accessed by JavaScript running in the browser
            and are only transmitted to our server over secure connections.
          </p>

          <h3>access_token</h3>
          <ul>
            <li>
              <strong>Purpose:</strong> Keeps you logged in during an active
              session.
            </li>
            <li>
              <strong>Type:</strong> Strictly necessary — required for the
              platform to function.
            </li>
            <li>
              <strong>Duration:</strong> 30 minutes from last activity.
            </li>
            <li>
              <strong>Third-party access:</strong> None.
            </li>
          </ul>

          <h3>refresh_token</h3>
          <ul>
            <li>
              <strong>Purpose:</strong> Allows the platform to issue a new
              access_token without requiring you to log in again.
            </li>
            <li>
              <strong>Type:</strong> Strictly necessary — required for
              persistent login sessions.
            </li>
            <li>
              <strong>Duration:</strong> 7 days.
            </li>
            <li>
              <strong>Third-party access:</strong> None.
            </li>
          </ul>
        </section>

        <section>
          <h2>3. Local &amp; Session Storage</h2>
          <p>
            In addition to cookies, iSpice uses browser-based storage for
            functional preferences:
          </p>

          <h3>localStorage — ispice_theme</h3>
          <ul>
            <li>
              <strong>Purpose:</strong> Remembers your theme preference (light
              or dark mode).
            </li>
            <li>
              <strong>Type:</strong> Functional — purely for your visual
              preference.
            </li>
            <li>
              <strong>Duration:</strong> Persists until you clear your browser
              data or change the setting.
            </li>
            <li>
              <strong>Third-party access:</strong> None. This value never
              leaves your device.
            </li>
          </ul>

          <h3>sessionStorage — ispice_geo</h3>
          <ul>
            <li>
              <strong>Purpose:</strong> Stores approximate geolocation data
              from your browser&apos;s geolocation API to improve marketplace
              relevance.
            </li>
            <li>
              <strong>Type:</strong> Functional — used only to show you
              relevant nearby listings.
            </li>
            <li>
              <strong>Duration:</strong> Cleared when you close the browser
              tab.
            </li>
            <li>
              <strong>Third-party access:</strong> None. This value never
              leaves your device.
            </li>
          </ul>
        </section>

        <section>
          <h2>4. What We Do Not Use</h2>
          <p>
            iSpice does <strong>not</strong> use:
          </p>
          <ul>
            <li>Analytics cookies or analytics services (no Google Analytics, no Mixpanel, no similar tools)</li>
            <li>Advertising or marketing cookies</li>
            <li>Tracking pixels or beacons</li>
            <li>Social media tracking widgets</li>
            <li>Third-party scripts for user behaviour tracking</li>
            <li>Fingerprinting or device identification techniques</li>
          </ul>
        </section>

        <section>
          <h2>5. Content Security &amp; Third-Party Scripts</h2>
          <p>
            iSpice enforces strict Content Security Policy (CSP) headers that
            block third-party scripts from executing on our platform. This
            prevents unauthorised tracking, data exfiltration, and cross-site
            scripting attacks.
          </p>
          <p>
            Our Permissions-Policy header restricts browser features:
          </p>
          <ul>
            <li>
              <strong>camera:</strong> Disabled — not used by iSpice.
            </li>
            <li>
              <strong>microphone:</strong> Disabled — not used by iSpice.
            </li>
            <li>
              <strong>geolocation:</strong> Restricted to first-party only —
              used only when you explicitly grant permission for marketplace
              relevance.
            </li>
          </ul>
        </section>

        <section>
          <h2>6. Managing Your Preferences</h2>
          <p>
            You can control your theme preference directly in the app settings.
            If you wish to disable geolocation, you can deny the permission
            prompt in your browser — the platform will continue to function
            normally.
          </p>
          <p>
            You may also clear cookies and browser storage at any time through
            your browser settings. This will log you out and reset your theme
            preference.
          </p>
        </section>

        <section>
          <h2>7. Changes to This Policy</h2>
          <p>
            We may update this Policy from time to time. We will notify you of
            material changes by email and in-app notification. Continued use of the platform after changes
            take effect constitutes acceptance of the updated Policy.
          </p>
        </section>

        <section>
          <h2>8. Contact</h2>
          <p>
            Questions about this Policy? Reach us at{" "}
            <a href="mailto:support@spicyin.com">
              support@spicyin.com
            </a>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
