import { Metadata } from "next";
import { LegalHeader, LegalProse, LegalCallout } from "@/components/legal/LegalProse";

export const metadata: Metadata = {
  title: "Account Suspension & Appeal Policy | Spicikles",
  description:
    "Understand how Spicikles handles account suspensions, terminations, and the appeal process.",
};

export default function SuspensionPolicyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <LegalHeader title="Account Suspension & Appeal Policy" date="Last updated: August 28, 2026" />

      <LegalProse>
        <h2>1. Temporary Restrictions</h2>
        <p>
          Spicikles may temporarily restrict your account if we detect activity
          that violates our Terms of Service or Community Guidelines. Temporary
          restrictions may include:
        </p>
        <ul>
          <li>Limiting your ability to post listings or reviews</li>
          <li>Restricting messaging or contact features</li>
          <li>Hiding content pending review</li>
          <li>Pausing account activity for investigation</li>
        </ul>
        <p>
          Temporary restrictions typically last between 7 days and
          90 days unless extended for further investigation.
        </p>

        <h2>2. Permanent Termination</h2>
        <p>
          In serious cases, Spicikles may permanently terminate your account.
          Permanent termination may result from:
        </p>
        <ul>
          <li>Selling or trading accounts</li>
          <li>Engaging in fraud, scams, or financial misconduct</li>
          <li>Harassing, threatening, or abusing other users</li>
          <li>Repeated and severe policy violations</li>
          <li>Illegal activity conducted through the platform</li>
          <li>Creating multiple accounts to evade restrictions</li>
        </ul>
        <p>
          You will be notified of permanent termination and the reason behind
          it. We may retain certain data as required by law or for fraud
          prevention purposes.
        </p>

        <h2>3. Emergency Action</h2>
        <p>
          Spicikles reserves the right to take immediate, emergency action without
          prior notice when:
        </p>
        <ul>
          <li>There is an imminent threat to user safety</li>
          <li>Illegal activity is actively occurring</li>
          <li>The platform or other users face significant risk</li>
          <li>Law enforcement requests immediate action</li>
        </ul>
        <p>
          Emergency actions are reviewed by our trust and safety team as soon as
          practicable after the action is taken.
        </p>

        <h2>4. Fraud Investigations</h2>
        <p>
          Accounts flagged for suspected fraud may be suspended immediately and
          subjected to a thorough investigation. During a fraud investigation:
        </p>
        <ul>
          <li>Your account and associated data will be reviewed</li>
          <li>Transactions may be frozen pending the outcome</li>
          <li>Third-party payment processors may be notified</li>
          <li>Relevant authorities may be contacted if required by law</li>
        </ul>
        <p>
          If fraud is confirmed, your account will be permanently terminated and
          you may be reported to the appropriate authorities.
        </p>

        <h2>5. Repeated Violations</h2>
        <p>
          If you repeatedly violate our policies, each subsequent action may be
          more severe than the last. Repeated violations demonstrate a pattern
          of disregard for our community guidelines and may result in:
        </p>
        <ul>
          <li>Extended temporary restrictions</li>
          <li>Permanent content removal</li>
          <li>Permanent account termination</li>
          <li>Blacklisting from creating new accounts</li>
        </ul>

        <h2>6. Appeal Process</h2>
        <p>
          If you believe your account has been suspended or terminated in error,
          you have the right to appeal. To submit an appeal:
        </p>
        <ul>
          <li>Contact our support team within 30 days</li>
          <li>Provide your account details and reason for appeal</li>
          <li>Include any supporting evidence or documentation</li>
          <li>Our team will review your appeal within 14 days</li>
        </ul>
        <LegalCallout>
          📧 support@spicikles.com
        </LegalCallout>
        <p>
          Appeals are reviewed by a team member who was not involved in the
          original decision. We will notify you of the outcome and any changes
          to your account status.
        </p>

        <h2>7. Proportionate Enforcement</h2>
        <p>
          Spicikles is committed to proportionate and fair enforcement. We consider
          factors such as:
        </p>
        <ul>
          <li>The severity of the violation</li>
          <li>Whether the violation was intentional or accidental</li>
          <li>Your history on the platform</li>
          <li>The impact on other users</li>
          <li>Whether you have cooperated with previous enforcement actions</li>
        </ul>
        <p>
          Our goal is to maintain a safe and trustworthy platform while treating
          all users fairly. If you have questions about enforcement actions,
          please contact us at support@spicikles.com.
        </p>
      </LegalProse>
    </main>
  );
}
