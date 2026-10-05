import type { Metadata } from "next";
import { LegalHeader, LegalProse } from "@/components/legal/LegalProse";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";

export const metadata: Metadata = {
  title: "Farmer Terms of Service | Spicikles",
  description:
    "Terms and conditions governing farmer use of the Spicikles marketplace platform.",
};

export default function FarmerTermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <LegalHeader title="Farmer Terms of Service" date="Last updated: August 28, 2026" />

      <LegalProse>
        <section>
          <h2>1. Acceptance of Terms</h2>
          <p>
            By creating an account or using Spicikles as a farmer, you agree to
            these Terms of Service. If you do not agree, do not use the
            platform.
          </p>
        </section>

        <section>
          <h2>2. Account Registration</h2>
          <p>To use Spicikles as a farmer you must create an account providing:</p>
          <ul>
            <li>Email address</li>
            <li>Full name</li>
            <li>Role (farmer)</li>
          </ul>
          <p>
            You are responsible for keeping your login credentials secure and
            for all activity that occurs under your account.
          </p>
        </section>

        <section>
          <h2>3. What You Provide</h2>
          <p>When using Spicikles you may be asked to provide:</p>
          <ul>
            <li>
              <strong>Yield quantity</strong> — the amount of produce you have
              available
            </li>
            <li>
              <strong>Commodity information</strong> — the type of crop or
              produce
            </li>
          </ul>
          <p>
            You do <strong>not</strong> need to provide a phone number or your
            precise location. Spicikles may request approximate location via your
            browser&apos;s geolocation API to improve marketplace relevance,
            but this is optional and never exact.
          </p>
        </section>

        <section>
          <h2>4. What You Can Do</h2>
          <p>As a registered farmer you can:</p>
          <ul>
            <li>Browse the marketplace for trader bids</li>
            <li>Express interest in bids posted by traders</li>
            <li>Chat directly with traders</li>
            <li>Log transactions in the calendar tool</li>
            <li>Use the profit analyser</li>
            <li>View current market rates</li>
          </ul>
        </section>

        <section>
          <h2>5. Ownership of Your Content</h2>
          <p>
            You retain full ownership of any listings, images, descriptions, or
            other content you submit to Spicikles. By posting content you grant
            Spicikles a non-exclusive,
            worldwide, royalty-free licence to display and promote your listings
            on the platform.
          </p>
        </section>

        <section>
          <h2>6. No Quality Guarantees</h2>
          <p>
            Spicikles is a marketplace connecting farmers and traders. We do{" "}
            <strong>not</strong> inspect, certify, or guarantee the quality,
            safety, or condition of any produce listed on the platform. All
            quality discussions and agreements are solely between you and the
            trader.
          </p>
        </section>

        <section>
          <h2>7. No Payment Processing</h2>
          <p>
            Spicikles does <strong>not</strong> process, hold, or mediate any
            payments between farmers and traders. Payment arrangements are made
            directly between parties. Spicikles is not responsible for
            non-payment, disputes, or financial losses.
          </p>
        </section>

        <section>
          <h2>8. Prohibited Conduct</h2>
          <p>You agree not to:</p>
          <ul>
            <li>Post misleading or false information about your produce</li>
            <li>Impersonate another person or business</li>
            <li>Use the platform to harass, spam, or defraud others</li>
            <li>Attempt to circumvent platform fees</li>
            <li>Violate any applicable law or regulation</li>
          </ul>
        </section>

        <section>
          <h2>9. Account Deactivation and Deletion</h2>
          <p>
            You may deactivate or permanently delete your account at any time
            through your account settings or by contacting us. Deactivation
            hides your profile; deletion removes your data in accordance with
            our <Link href="/legal/privacy">Privacy Policy</Link>.
          </p>
          <p>
            Spicikles reserves the right to suspend or terminate accounts that
            violate these Terms, with or without notice.
          </p>
        </section>

        <section>
          <h2>10. Limitation of Liability</h2>
          <p>
            To the fullest extent permitted by applicable law, Spicikles and its
            affiliates shall not be liable for any indirect, incidental,
            special, consequential, or punitive damages arising out of your use
            of the platform, including but not limited to loss of profits,
            produce, or data.
          </p>
        </section>

        <section>
          <h2>11. Changes to These Terms</h2>
          <p>
            We may update these Terms from time to time. We will notify you of
            material changes by email and in-app notification. Continued use of the platform after changes
            take effect constitutes acceptance of the updated Terms.
          </p>
        </section>

        <section>
          <h2>12. Contact</h2>
          <p>
            Questions about these Terms? Reach us at{" "}
            <a href="mailto:support@spicikles.com">
              support@spicikles.com
            </a>
            .
          </p>
        </section>
      </LegalProse>
    </main>
  );
}
