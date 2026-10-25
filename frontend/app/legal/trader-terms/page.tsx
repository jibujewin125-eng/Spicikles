import type { Metadata } from "next";
import { LegalHeader, LegalProse } from "@/components/legal/LegalProse";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";

export const metadata: Metadata = {
  title: "Trader Terms of Service | Spicikles",
  description:
    "Terms and conditions governing trader use of the Spicikles marketplace platform.",
};

export default function TraderTermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <LegalHeader title="Trader Terms of Service" date="Last updated: August 28, 2026" />

      <LegalProse>
        <section>
          <h2>1. Acceptance of Terms</h2>
          <p>
            By creating an account or using Spicikles as a trader, you agree to
            these Terms of Service. If you do not agree, do not use the
            platform.
          </p>
        </section>

        <section>
          <h2>2. Account Registration</h2>
          <p>To use Spicikles as a trader you must create an account providing:</p>
          <ul>
            <li>Email address</li>
            <li>Full name</li>
            <li>Role (trader)</li>
          </ul>
          <p>
            You are responsible for keeping your login credentials secure and
            for all activity that occurs under your account.
          </p>
        </section>

        <section>
          <h2>3. Trader Profile Information</h2>
          <p>
            To create a complete trader profile you will be asked to provide:
          </p>
          <ul>
            <li>
              <strong>Store name</strong> — the name of your business or stall
            </li>
            <li>
              <strong>Zone</strong> — your general trading area
            </li>
            <li>
              <strong>Address</strong> — your business address
            </li>
            <li>
              <strong>Business type</strong> — e.g. wholesaler, retailer,
              aggregator (wholesaler, retailer, aggregator)
            </li>
            <li>
              <strong>Location (lat/lng)</strong> — approximate coordinates used
              to display your position on the map
            </li>
          </ul>
          <p>
            Your profile is publicly visible to farmers browsing the
            marketplace map.
          </p>
        </section>

        <section>
          <h2>4. What You Can Do</h2>
          <p>As a registered trader you can:</p>
          <ul>
            <li>Create and publish bids for produce</li>
            <li>Upload product photos alongside your bids</li>
            <li>Receive expressions of interest from farmers</li>
            <li>Chat directly with farmers</li>
            <li>View analytics on bid performance and engagement</li>
          </ul>
        </section>

        <section>
          <h2>5. Verified Status</h2>
          <p>
            Spicikles may grant you a <strong>Verified</strong> badge after
            admin review of your profile and documentation. Verification is
            discretionary and may be revoked if information is found to be
            inaccurate or if you breach these Terms.
          </p>
          <p>
            [Verification requires submission of a valid government-issued ID
            and business registration document. Review typically takes 2-3
            business days.]
          </p>
        </section>

        <section>
          <h2>6. Ownership of Your Content</h2>
          <p>
            You retain full ownership of any bids, images, descriptions, or
            other content you submit to Spicikles. By posting content you grant
            Spicikles a non-exclusive,
            worldwide, royalty-free licence to display and promote your bids on
            the platform.
          </p>
        </section>

        <section>
          <h2>7. Prohibited Conduct</h2>
          <p>You agree not to:</p>
          <ul>
            <li>
              Post fake or misleading bids that you do not intend to fulfil
            </li>
            <li>
              Manipulate market rates, prices, or demand signals on the platform
            </li>
            <li>Impersonate another trader or business</li>
            <li>Use the platform to harass, spam, or defraud farmers</li>
            <li>
              Attempt to circumvent platform fees
            </li>
            <li>Violate any applicable law or regulation</li>
          </ul>
        </section>

        <section>
          <h2>8. No Payment Processing</h2>
          <p>
            Spicikles does <strong>not</strong> process, hold, or mediate any
            payments between traders and farmers. Payment arrangements are made
            directly between parties. Spicikles is not responsible for
            non-payment, disputes, or financial losses.
          </p>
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
          <h2>12. Location Information You Provide</h2>
          <p>
            You choose how your buying location appears on the trader map:
            either a precise pin you place, or a city-level area you type in
            (the city name plus, optionally, a short landmark note such as
            &ldquo;about 4 km from Kottayam railway station&rdquo;).
          </p>
          <p>
            If you type your city, Spicikles resolves the name on the server
            and stores only the city-level area (about a square kilometre) and
            the place names — never your precise coordinates. Any earlier
            precise pin is replaced at the same time, so nothing finer is kept
            once the city-level option is on. What other users see is your
            city, state, your landmark note and an approximate area marker —
            the map is available to signed-in users only.
          </p>
          <ul>
            <li>
              You must not enter a location that is not genuinely connected to
              your trading activity, or another person&apos;s location
            </li>
            <li>
              You can update your location at any time, or remove it entirely;
              removal deletes all stored location data
            </li>
            <li>
              The privacy switches in your settings (&ldquo;profile
              discoverable&rdquo; and &ldquo;show approximate location&rdquo;)
              also govern this data
            </li>
            <li>
              See the <Link href="/legal/privacy">Privacy Policy</Link>
              (section 2.7) for the full description of how this data is
              handled, including how the typed city name is sent to the
              OpenStreetMap geocoding service
            </li>
          </ul>
        </section>

        <section>
          <h2>13. Contact</h2>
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
