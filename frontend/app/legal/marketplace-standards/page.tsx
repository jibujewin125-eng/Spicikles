import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Community & Marketplace Standards | iSpice",
  description:
    "Community guidelines, prohibited conduct, and enforcement policies for the iSpice marketplace.",
};

export default function MarketplaceStandardsPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold mb-6">Community & Marketplace Standards</h1>
      <p className="text-sm text-muted-foreground mb-8">
        Last updated: August 28, 2026
      </p>

      <div className="prose prose-neutral dark:prose-invert max-w-none space-y-8">
        <section>
          <h2>1. Purpose</h2>
          <p>
            iSpice is a marketplace connecting farmers, traders, and buyers in
            the spice industry. These Standards exist to keep the platform safe,
            fair, and trustworthy for everyone. By using iSpice you agree to
            follow these rules.
          </p>
        </section>

        <section>
          <h2>2. Prohibited Conduct</h2>
          <p>You must not:</p>
          <ul>
            <li>
              <strong>Impersonation</strong> — pretend to be another person,
              farmer, trader, or business, or misrepresent your affiliation with
              any entity.
            </li>
            <li>
              <strong>Fraud and scams</strong> — use deceptive practices to
              obtain money, goods, or personal information from other users.
            </li>
            <li>
              <strong>Phishing</strong> — attempt to collect login credentials
              or sensitive data through fake login pages, messages, or links.
            </li>
            <li>
              <strong>Fake listings</strong> — post listings for produce, goods,
              or services that you do not have, do not exist, or are materially
              different from what is described.
            </li>
            <li>
              <strong>Fake bids</strong> — place bids you do not intend to
              fulfil, or use multiple accounts to artificially influence bidding
              activity.
            </li>
            <li>
              <strong>Market manipulation</strong> — artificially inflate or
              deflate prices, coordinate with others to manipulate supply or
              demand, or otherwise distort marketplace signals.
            </li>
            <li>
              <strong>Spam</strong> — post repetitive, irrelevant, or
              unsolicited content, messages, or listings.
            </li>
            <li>
              <strong>Harassment</strong> — threaten, bully, intimidate, or
              unwantedly contact other users, including through chat or messages.
            </li>
            <li>
              <strong>Illegal transactions</strong> — use iSpice to facilitate
              transactions that violate any applicable law or regulation.
            </li>
            <li>
              <strong>Stolen goods</strong> — list or trade produce or goods
              that you know or should know are stolen or obtained unlawfully.
            </li>
            <li>
              <strong>Privacy violations</strong> — share another person&apos;s
              personal information without their consent, or collect data
              through deceptive means.
            </li>
            <li>
              <strong>Malware</strong> — upload, distribute, or link to
              software viruses, worms, trojans, or any other malicious code.
            </li>
            <li>
              <strong>Unauthorized scraping</strong> — use automated tools to
              access, copy, or monitor the platform without iSpice&apos;s prior
              written permission.
            </li>
            <li>
              <strong>Account sharing</strong> — let someone else use your
              account credentials, or access another user&apos;s account without
              authorization.
            </li>
          </ul>
        </section>

        <section>
          <h2>3. Content Standards</h2>
          <p>
            All content you post — listings, messages, profile information —
            must be truthful, accurate, and not misleading. You are responsible
            for the accuracy of your own content. iSpice does not verify every
            listing but may remove content that violates these Standards.
          </p>
        </section>

        <section>
          <h2>4. Fair Dealing</h2>
          <p>
            You must act honestly and in good faith on the platform. This means:
          </p>
          <ul>
            <li>Follow through on commitments you make to other users</li>
            <li>Communicate clearly and respectfully</li>
            <li>Disclose material facts about your produce or transactions</li>
            <li>Do not exploit other users&apos; trust or inexperience</li>
          </ul>
        </section>

        <section>
          <h2>5. Enforcement Levels</h2>
          <p>
            iSpice applies enforcement proportionate to the severity and
            frequency of a violation. Actions may include, but are not limited
            to:
          </p>
          <ul>
            <li>
              <strong>Warning</strong> — a formal notice informing you of the
              violation and requesting corrective action.
            </li>
            <li>
              <strong>Content removal</strong> — removal of specific listings,
              messages, or other content that violates these Standards.
            </li>
            <li>
              <strong>Feature restriction</strong> — temporary limitation of
              access to specific platform features (e.g., posting new listings,
              sending messages).
            </li>
            <li>
              <strong>Temporary suspension</strong> — suspension of your account
              for a defined period, preventing all platform access.
            </li>
            <li>
              <strong>Permanent suspension</strong> — permanent termination of
              your account and access to the platform.
            </li>
            <li>
              <strong>Law enforcement referral</strong> — referral to
              appropriate authorities where conduct may constitute a criminal
              offence or legal violation.
            </li>
          </ul>
        </section>

        <section>
          <h2>6. Proportionate Enforcement</h2>
          <p>
            iSpice considers the following factors when determining the
            appropriate enforcement action:
          </p>
          <ul>
            <li>The severity of the violation</li>
            <li>Whether the violation was intentional or accidental</li>
            <li>The user&apos;s history of compliance</li>
            <li>The impact on other users</li>
            <li>Whether the violation is a first offence or a repeat</li>
          </ul>
          <p>
            Minor or first-time violations will generally result in a warning
            or content removal. Serious violations, repeated offences, or
            conduct that puts other users at risk may result in immediate
            suspension or law enforcement referral.
          </p>
        </section>

        <section>
          <h2>7. Reporting Violations</h2>
          <p>
            If you encounter content or behaviour that violates these Standards,
            please report it to us at{" "}
            <a href="mailto:support@spicyin.com">
              support@spicyin.com
            </a>
            . Include as much detail as possible, including screenshots or
            links, so we can investigate promptly.
          </p>
        </section>

        <section>
          <h2>8. Appeals</h2>
          <p>
            If you believe an enforcement action was taken in error, you may
            appeal by contacting us at{" "}
            <a href="mailto:support@spicyin.com">
              support@spicyin.com
            </a>
            . We will review your appeal and respond within 14 business days.
          </p>
        </section>

        <section>
          <h2>9. Changes to These Standards</h2>
          <p>
            We may update these Standards from time to time. We will notify you
            of material changes by email and in-app notification. Continued use of the platform after changes
            take effect constitutes acceptance of the updated Standards.
          </p>
        </section>

        <section>
          <h2>10. Contact</h2>
          <p>
            Questions about these Standards? Reach us at{" "}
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
