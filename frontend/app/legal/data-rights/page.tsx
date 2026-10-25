import type { Metadata } from "next";
import { LegalHeader, LegalProse } from "@/components/legal/LegalProse";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";

export const metadata: Metadata = {
  title: "Your Data Rights | Spicikles",
  description:
    "Your rights over personal data on Spicikles — access, correct, delete, and manage how your information is used.",
};

export default function DataRightsPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <LegalHeader title="Your Data Rights" date="Last updated: August 28, 2026" />

      <LegalProse>
        <section>
          <h2>Overview</h2>
          <p>
            You have rights over the personal data you share with Spicikles. This
            page explains what those rights are and how to exercise them. We
            believe in plain language — no legal jargon where we can avoid it.
          </p>
          <p>
            If you have questions about any of these rights, contact us at{" "}
            <strong>privacy@spicikles.com</strong>.
          </p>
        </section>

        <section>
          <h2>1. Access Your Data</h2>
          <p>You can view your personal data in two ways:</p>
          <ul>
            <li>
              <strong>Settings page:</strong> Navigate to your profile in the
              app settings to see the information we hold about you — name,
              email, phone, location, and role.
            </li>
            <li>
              <strong>API endpoint:</strong> Authenticated users can access
              their data directly via the <code>/auth/me</code> endpoint,
              which returns your full profile record.
            </li>
          </ul>
          <p>
            If you need a more comprehensive export of your data (including
            activity logs, messages, and listings), please email{" "}
            <strong>privacy@spicikles.com</strong> and we will provide it within
            30 days.
          </p>
        </section>

        <section>
          <h2>
            2. Correct Inaccurate Data
          </h2>
          <p>
            If any of your personal information is inaccurate or incomplete,
            you can correct it yourself through your{" "}
            <strong>profile settings</strong> in the app. This includes:
          </p>
          <ul>
            <li>Name and display name</li>
            <li>Email address</li>
            <li>Phone number</li>
            <li>
              Location details (traders: change or remove your city-level area
              or map pin at any time from the trader map)
            </li>
          </ul>
          <p>
            For changes that require verification (such as email address
            changes), we may ask you to confirm ownership of the new address
            before the change takes effect.
          </p>
        </section>

        <section>
          <h2>
            3. Request Data Deletion
          </h2>
          <p>
            You can request account deletion through the{" "}
            <strong>account settings</strong> page. When you delete your
            account:
          </p>
          <ul>
            <li>
              Your account is <strong>anonymized</strong> — your email is
              replaced with <code>deleted@deleted.local</code> and your name
              is removed.
            </li>
            <li>
              Your listings, bids, and messages are disassociated from your
              identity.
            </li>
            <li>
              Data that has been shared with other users (e.g., completed
              transactions) may be retained in anonymized form.
            </li>
            <li>
              We do <strong>not</strong> perform true database deletion — data
              is irreversibly anonymized instead, to preserve the integrity
              of marketplace records.
            </li>
          </ul>
          <p>
            If you require full deletion (where technically and legally
            possible), contact{" "}
            <strong>privacy@spicikles.com</strong> with your request. We will
            respond within 30 days.
          </p>
        </section>

        <section>
          <h2>
            4. Withdraw Consent
          </h2>
          <p>
            Where we rely on your consent to process data (such as for
            marketing communications or optional analytics), you can withdraw
            that consent at any time through your{" "}
            <strong>privacy settings</strong>.
          </p>
          <p>
            Available toggles include:
          </p>
          <ul>
            <li>
              <strong>Marketing emails:</strong> Newsletters, product updates,
              and promotional content.
            </li>
            <li>
              <strong>Analytics tracking:</strong> Anonymized usage data that
              helps us improve the platform.
            </li>
            <li>
              <strong>Third-party sharing:</strong> Sharing data with trusted
              partners for service delivery.
            </li>
          </ul>
          <p>
            Withdrawing consent does not affect the lawfulness of processing
            that was based on consent before its withdrawal.
          </p>
        </section>

        <section>
          <h2>
            5. Manage Communications
          </h2>
          <p>
            You control what communications you receive. Go to{" "}
            <strong>Notification Preferences</strong> in your settings to:
          </p>
          <ul>
            <li>Choose which notifications you receive (email, in-app, or both)</li>
            <li>Opt out of non-essential notifications</li>
            <li>Set quiet hours for push notifications</li>
          </ul>
          <p>
            We will always send essential communications (security alerts,
            account changes, legal updates) regardless of your preferences —
            these are required for the service to function.
          </p>
        </section>

        <section>
          <h2>
            6. Raise a Grievance
          </h2>
          <p>
            If you believe your data rights have not been respected, or you
            have a complaint about how your data is being handled, you can
            raise a grievance by emailing{" "}
            <strong>grievance@spicikles.com</strong>.
          </p>
          <p>
            Please include:
          </p>
          <ul>
            <li>Your name and registered email address</li>
            <li>A clear description of your concern</li>
            <li>Any supporting evidence or references</li>
          </ul>
          <p>
            We aim to acknowledge all grievances within 24 hours and resolve
            them within 30 days. See our{" "}
            <Link href="/legal/grievance">
              Grievance Redressal Policy
            </Link>{" "}
            for the full process.
          </p>
        </section>

        <section>
          <h2>Contact</h2>
          <p>
            For any data-related questions, requests, or concerns:
          </p>
          <p>
            <strong>Privacy &amp; Data:</strong>{" "}
            <a href="mailto:privacy@spicikles.com">
              privacy@spicikles.com
            </a>
            <br />
            <strong>Grievances:</strong>{" "}
            <a href="mailto:grievance@spicikles.com">
              grievance@spicikles.com
            </a>
          </p>
        </section>
      </LegalProse>
    </main>
  );
}
