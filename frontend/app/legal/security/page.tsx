import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Security & Responsible Disclosure | iSpice",
  description:
    "How iSpice protects your data, our security practices, and how to report vulnerabilities.",
};

export default function SecurityPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="mb-2 text-3xl font-bold tracking-tight">
        Security &amp; Responsible Disclosure
      </h1>
      <p className="mb-8 text-sm text-muted-foreground">
        Last updated: August 28, 2026
      </p>

      <div className="space-y-8 text-base leading-relaxed">
        <section>
          <h2 className="mb-3 text-xl font-semibold">Our Commitment</h2>
          <p>
            We take the security of your data and our platform seriously. This
            page explains the technical measures we have in place and how you
            can report security issues to us. We believe in transparency — if
            something is not listed here, it means we do not currently claim
            it.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            Authentication &amp; Password Security
          </h2>
          <ul className="list-disc space-y-1 pl-6">
            <li>
              <strong>Passwords</strong> are hashed using{" "}
              <strong>bcrypt</strong> before storage. We never store plain-text
              passwords.
            </li>
            <li>
              <strong>Session tokens</strong> are issued as JWTs stored in{" "}
              <strong>HttpOnly cookies</strong>, signed with the HS256
              algorithm. Access tokens expire after{" "}
              <strong>30 minutes</strong>; refresh tokens expire after{" "}
              <strong>7 days</strong>.
            </li>
            <li>
              <strong>Two-factor authentication (2FA)</strong> is supported
              via <strong>TOTP</strong> (time-based one-time passwords).
              Backup codes are provided for account recovery when 2FA is
              enabled.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">Rate Limiting</h2>
          <p>
            To protect against brute-force attacks, we apply rate limiting
            on sensitive endpoints:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>
              <strong>Login:</strong> Maximum of <strong>5 attempts</strong>{" "}
              per <strong>5-hour window</strong>.
            </li>
            <li>
              <strong>Registration:</strong> Maximum of <strong>5 attempts</strong>{" "}
              per <strong>5-hour window</strong>.
            </li>
          </ul>
          <p className="mt-2">
            After exceeding the limit, the account or IP is temporarily
            blocked from further attempts.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            Account Change Protections
          </h2>
          <ul className="list-disc space-y-1 pl-6">
            <li>
              A <strong>24-hour cooldown</strong> is enforced on password
              changes and username changes. This limits the window for
              unauthorized account takeovers.
            </li>
            <li>
              Email address changes require verification of the new address
              before the change takes effect.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">Session Management</h2>
          <ul className="list-disc space-y-1 pl-6">
            <li>
              Sessions are tracked by <strong>IP address and device
              fingerprint</strong>.
            </li>
            <li>
              Suspicious session activity (e.g., login from a new device or
              location) may trigger additional verification or session
              invalidation.
            </li>
            <li>
              Users can view and revoke active sessions from their account
              settings.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">Transport &amp; Headers</h2>
          <ul className="list-disc space-y-1 pl-6">
            <li>
              <strong>HTTPS</strong> is enforced for all connections.
            </li>
            <li>
              <strong>Content Security Policy (CSP)</strong> headers are set
              to restrict which resources the browser is allowed to load.
            </li>
            <li>
              <strong>X-Frame-Options: DENY</strong> — the platform cannot
              be embedded in iframes on other sites.
            </li>
            <li>
              <strong>X-Content-Type-Options: nosniff</strong> — prevents
              browsers from MIME-type sniffing responses.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            Account Deactivation &amp; Deletion
          </h2>
          <p>
            You can deactivate your account at any time through your account
            settings. Deactivated accounts are immediately prevented from
            logging in but data is retained for a period of 90
            days to allow for reactivation.
          </p>
          <p className="mt-2">
            Deletion requests anonymize your account data — your email is
            replaced with <code>deleted@deleted.local</code> and your
            profile information is removed. See our{" "}
            <a href="/legal/data-rights" className="underline underline-offset-2 hover:text-primary">
              Data Rights
            </a>{" "}
            page for full details.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            What We Do Not Claim
          </h2>
          <p>
            In the interest of honesty, we want to be clear about what we do{" "}
            <strong>not</strong> currently claim:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>We do not claim <strong>SOC 2</strong> compliance.</li>
            <li>We do not claim <strong>ISO 27001</strong> certification.</li>
            <li>We do not claim <strong>PCI DSS</strong> compliance (we do not process payments directly).</li>
          </ul>
          <p className="mt-2">
            We implement security best practices appropriate for our scale
            and stage, and we are committed to improving these measures as
            we grow.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            Responsible Disclosure
          </h2>
          <p>
            If you discover a security vulnerability in iSpice, we ask that
            you report it responsibly rather than disclosing it publicly.
          </p>
          <p className="mt-2">
            <strong>How to report:</strong> Email{" "}
            <strong>
              <a href="mailto:security@spicyin.com" className="underline underline-offset-2 hover:text-primary">
                security@spicyin.com
              </a>
            </strong>{" "}
            with:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>A description of the vulnerability</li>
            <li>Steps to reproduce the issue</li>
            <li>Any relevant logs, screenshots, or proof of concept</li>
            <li>Your contact information for follow-up</li>
          </ul>
          <p className="mt-2">
            <strong>What to expect:</strong>
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>
              We will acknowledge receipt of your report within{" "}
              <strong>48 hours</strong>.
            </li>
            <li>
              We will work with you to understand and validate the issue.
            </li>
            <li>
              We will apply a fix and notify you once it is resolved.
            </li>
            <li>
              We will not take legal action against researchers who report
              vulnerabilities in good faith and do not exploit them beyond
              what is necessary to demonstrate the issue.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">Contact</h2>
          <p>
            For security-related inquiries:
          </p>
          <p className="mt-2">
            <strong>Security reports:</strong>{" "}
            <a href="mailto:security@spicyin.com" className="underline underline-offset-2 hover:text-primary">
              security@spicyin.com
            </a>
            <br />
            <strong>General privacy questions:</strong>{" "}
            <a href="mailto:privacy@spicyin.com" className="underline underline-offset-2 hover:text-primary">
              privacy@spicyin.com
            </a>
          </p>
        </section>
      </div>
    </main>
  );
}
