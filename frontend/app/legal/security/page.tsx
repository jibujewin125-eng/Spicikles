import type { Metadata } from "next";
import { LegalHeader, LegalProse } from "@/components/legal/LegalProse";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";

export const metadata: Metadata = {
  title: "Security & Responsible Disclosure | Spicikles",
  description:
    "How Spicikles protects your data, our security practices, and how to report vulnerabilities.",
};

export default function SecurityPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <LegalHeader title="Security & Responsible Disclosure" date="Last updated: August 28, 2026" />

      <LegalProse>
        <section>
          <h2>Our Commitment</h2>
          <p>
            We take the security of your data and our platform seriously. This
            page explains the technical measures we have in place and how you
            can report security issues to us. We believe in transparency — if
            something is not listed here, it means we do not currently claim
            it.
          </p>
        </section>

        <section>
          <h2>
            Authentication &amp; Password Security
          </h2>
          <ul>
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
          <h2>Rate Limiting</h2>
          <p>
            To protect against brute-force attacks, we apply rate limiting
            on sensitive endpoints:
          </p>
          <ul>
            <li>
              <strong>Login:</strong> Maximum of <strong>5 attempts</strong>{" "}
              per <strong>5-hour window</strong>.
            </li>
            <li>
              <strong>Registration:</strong> Maximum of <strong>5 attempts</strong>{" "}
              per <strong>5-hour window</strong>.
            </li>
          </ul>
          <p>
            After exceeding the limit, the account or IP is temporarily
            blocked from further attempts.
          </p>
        </section>

        <section>
          <h2>
            Account Change Protections
          </h2>
          <ul>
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
          <h2>Session Management</h2>
          <ul>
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
          <h2>Transport &amp; Headers</h2>
          <ul>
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
          <h2>
            Account Deactivation &amp; Deletion
          </h2>
          <p>
            You can deactivate your account at any time through your account
            settings. Deactivated accounts are immediately prevented from
            logging in but data is retained for a period of 90
            days to allow for reactivation.
          </p>
          <p>
            Deletion requests anonymize your account data — your email is
            replaced with <code>deleted@deleted.local</code> and your
            profile information is removed. See our{" "}
            <Link href="/legal/data-rights">
              Data Rights
            </Link>{" "}
            page for full details.
          </p>
        </section>

        <section>
          <h2>
            What We Do Not Claim
          </h2>
          <p>
            In the interest of honesty, we want to be clear about what we do{" "}
            <strong>not</strong> currently claim:
          </p>
          <ul>
            <li>We do not claim <strong>SOC 2</strong> compliance.</li>
            <li>We do not claim <strong>ISO 27001</strong> certification.</li>
            <li>We do not claim <strong>PCI DSS</strong> compliance (we do not process payments directly).</li>
          </ul>
          <p>
            We implement security best practices appropriate for our scale
            and stage, and we are committed to improving these measures as
            we grow.
          </p>
        </section>

        <section>
          <h2>
            Responsible Disclosure
          </h2>
          <p>
            If you discover a security vulnerability in Spicikles, we ask that
            you report it responsibly rather than disclosing it publicly.
          </p>
          <p>
            <strong>How to report:</strong> Email{" "}
            <strong>
              <a href="mailto:security@spicikles.com">
                security@spicikles.com
              </a>
            </strong>{" "}
            with:
          </p>
          <ul>
            <li>A description of the vulnerability</li>
            <li>Steps to reproduce the issue</li>
            <li>Any relevant logs, screenshots, or proof of concept</li>
            <li>Your contact information for follow-up</li>
          </ul>
          <p>
            <strong>What to expect:</strong>
          </p>
          <ul>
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
          <h2>Contact</h2>
          <p>
            For security-related inquiries:
          </p>
          <p>
            <strong>Security reports:</strong>{" "}
            <a href="mailto:security@spicikles.com">
              security@spicikles.com
            </a>
            <br />
            <strong>General privacy questions:</strong>{" "}
            <a href="mailto:privacy@spicikles.com">
              privacy@spicikles.com
            </a>
          </p>
        </section>
      </LegalProse>
    </main>
  );
}
