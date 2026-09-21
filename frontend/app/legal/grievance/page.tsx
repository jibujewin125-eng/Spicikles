import type { Metadata } from "next";
import { LegalHeader, LegalProse } from "@/components/legal/LegalProse";

export const metadata: Metadata = {
  title: "Grievance Redressal | Spicikles",
  description:
    "How to raise a grievance with Spicikles and what to expect from our redressal process.",
};

export default function GrievancePage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <LegalHeader title="Grievance Redressal Mechanism" date="Last updated: August 28, 2026" />

      <LegalProse>
        <section>
          <h2>1. What Is a Grievance?</h2>
          <p>
            A grievance is any complaint, concern, or issue you wish to raise
            about your experience on Spicikles. This includes, but is not limited
            to:
          </p>
          <ul>
            <li>
              <strong>Privacy concerns:</strong> How your personal data is
              collected, used, stored, or shared.
            </li>
            <li>
              <strong>Marketplace issues:</strong> Fraudulent listings,
              misleading product descriptions, or suspicious activity from
              other users.
            </li>
            <li>
              <strong>Content complaints:</strong> Content that violates our
              policies or that you believe is inappropriate.
            </li>
            <li>
              <strong>Account issues:</strong> Problems with access,
              suspension, deactivation, or security of your account.
            </li>
            <li>
              <strong>Transaction disputes:</strong> Issues arising from
              trades, bids, or communications with other users.
            </li>
            <li>
              <strong>Platform functionality:</strong> Bugs, errors, or
              features that are not working as expected.
            </li>
          </ul>
        </section>

        <section>
          <h2>
            2. How to Submit a Grievance
          </h2>
          <p>
            To raise a grievance, send an email to{" "}
            <strong>
              <a href="mailto:grievance@spicikles.com">
                grievance@spicikles.com
              </a>
            </strong>
            . This is the dedicated channel for all grievance-related
            communications.
          </p>
          <p>
            Please include the following information in your email:
          </p>
          <ul>
            <li>Your full name</li>
            <li>Your registered email address on Spicikles</li>
            <li>Your account ID (if available)</li>
            <li>A clear and concise description of the grievance</li>
            <li>
              Relevant dates, usernames, listing IDs, or transaction
              references
            </li>
            <li>Any supporting evidence (screenshots, links, etc.)</li>
          </ul>
          <p>
            Grievances submitted through other channels (e.g., social media or
            in-app chat) may not be processed through this mechanism and
            should be re-sent to the email above.
          </p>
        </section>

        <section>
          <h2>
            3. Acknowledgment Process
          </h2>
          <p>
            Once we receive your grievance:
          </p>
          <ol>
            <li>
              <strong>Acknowledgment:</strong> We will confirm receipt of your
              grievance within <strong>48 hours</strong> via email.
            </li>
            <li>
              <strong>Assessment:</strong> Our team will review the details
              and classify the grievance by type and severity.
            </li>
            <li>
              <strong>Investigation:</strong> We will investigate the matter,
              which may involve reviewing account activity, platform logs,
              and communications with other users.
            </li>
            <li>
              <strong>Resolution:</strong> We will provide a written response
              with our findings and any actions taken.
            </li>
          </ol>
        </section>

        <section>
          <h2>
            4. Expected Response Timeline
          </h2>
          <p>
            We aim to resolve grievances within the following timeframes:
          </p>
          <ul>
            <li>
              <strong>Acknowledgment:</strong> Within 48 hours of receipt
            </li>
            <li>
              <strong>Standard grievances:</strong> Resolution within{" "}
              30 days
            </li>
            <li>
              <strong>Complex matters:</strong> If resolution takes longer
              than 30 days, we will inform you of the delay and
              provide a revised timeline.
            </li>
          </ul>
          <p>
            Timelines may vary depending on the complexity of the issue and
            the information available to us.
          </p>
        </section>

        <section>
          <h2>5. Escalation Path</h2>
          <p>
            If you are not satisfied with the initial resolution, you may
            escalate your grievance:
          </p>
          <ol>
            <li>
              <strong>First escalation:</strong> Reply to the resolution email
              and request a review by a senior team member.
            </li>
            <li>
              <strong>Second escalation:</strong> Contact the Grievance
              Officer directly at{" "}
              <strong>grievance@spicikles.com</strong> with the subject line
              &quot;Escalation — the Grievance Officer&quot;.
            </li>
          </ol>
          <p>
            The Grievance Officer will review escalated matters and provide
            a final response. The name of the designated Grievance Officer
            is <strong>Grievance Officer</strong>.
          </p>
          <p>
            If you remain unsatisfied after the final response, you may
            have the right to approach the relevant data protection
            authority or seek legal remedies under applicable law.
          </p>
        </section>

        <section>
          <h2>
            6. Types of Complaints
          </h2>
          <p>
            Below is a summary of the types of complaints we handle and what
            to expect:
          </p>
          <ul>
            <li>
              <strong>Privacy complaints:</strong> Related to data handling,
              consent, access, or deletion requests. Reviewed in accordance
              with our Privacy Policy and applicable data protection laws.
            </li>
            <li>
              <strong>Marketplace complaints:</strong> Fraudulent activity,
              misleading listings, or violations of our Marketplace Standards.
              May involve investigation of the reported user&apos;s account.
            </li>
            <li>
              <strong>Content complaints:</strong> Inappropriate, offensive,
              or policy-violating content. We will review and take action
              consistent with our Community Guidelines.
            </li>
            <li>
              <strong>Account complaints:</strong> Unauthorized access,
              unfair suspension, or account-related issues. We will
              investigate and respond with appropriate actions.
            </li>
            <li>
              <strong>Transaction complaints:</strong> Disputes between
              users. While we facilitate communication, we are not a party
              to transactions and may have limited ability to intervene.
            </li>
          </ul>
        </section>

        <section>
          <h2>7. Contact</h2>
          <p>
            All grievance-related correspondence should be directed to:
          </p>
          <p>
            <strong>Email:</strong>{" "}
            <a href="mailto:grievance@spicikles.com">
              grievance@spicikles.com
            </a>
            <br />
            <strong>Grievance Officer:</strong> Grievance Officer
          </p>
          <p>
            Please do not include sensitive information (such as passwords or
            payment details) in your grievance email.
          </p>
        </section>
      </LegalProse>
    </main>
  );
}
