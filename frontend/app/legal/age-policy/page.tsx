import { Metadata } from "next";
import { LegalHeader, LegalProse, LegalCallout } from "@/components/legal/LegalProse";

export const metadata: Metadata = {
  title: "Age & Children's Safety Policy | Spicikles",
  description:
    "Learn about our minimum age requirements and how we protect children's safety under the DPDP Act.",
};

export default function AgePolicyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <LegalHeader title="Age & Children's Safety Policy" date="Last updated: August 28, 2026" />

      <LegalProse>
        <h2>1. Minimum Age Requirement</h2>
        <p>
          Spicikles is not intended for anyone under the age of 18. By using our
          platform, you confirm that you are at least 18 years old. We do not
          knowingly allow anyone under 18 to create an account or use our
          services.
        </p>

        <h2>
          2. How We Verify Age
        </h2>
        <p>
          We currently rely on self-declaration during the account registration
          process. We do not perform active age verification through third-party
          services or identity checks at this time.
        </p>
        <p>
          You must provide truthful information about your age when signing up.
          Misrepresenting your age is a violation of our Terms of Service.
        </p>

        <h2>
          3. We Do Not Collect Children&apos;s Data
        </h2>
        <p>
          Under the Digital Personal Data Protection Act, 2023 (DPDP Act), a
          &quot;child&quot; is defined as any individual under the age of 18.
          We do not knowingly collect, store, or process personal data from
          children.
        </p>
        <p>
          If we discover that a child&apos;s personal data has been collected
          without proper consent, we will take immediate steps to delete that
          data from our systems.
        </p>

        <h2>
          4. Parental Requests
        </h2>
        <p>
          If you are a parent or legal guardian and believe your child under 18
          has used Spicikles or provided personal information on our platform,
          please contact us at:
        </p>
        <LegalCallout>
          📧 grievance@spicikles.com
        </LegalCallout>
        <p>
          We will promptly investigate and take appropriate action, including
          deletion of any data associated with the child&apos;s account.
        </p>

        <h2>
          5. Account Removal
        </h2>
        <p>
          If we become aware that a user is under 18, or if we discover that
          personal data of a child has been collected through our platform, we
          will:
        </p>
        <ul>
          <li>Immediately suspend the associated account</li>
          <li>Delete all personal data related to the child</li>
          <li>Notify the parent or guardian if they have contacted us</li>
          <li>Permanently terminate the account</li>
        </ul>

        <h2>
          6. Our Commitment
        </h2>
        <p>
          Protecting children online is a serious responsibility. Spicikles is
          committed to complying with all applicable laws, including the DPDP
          Act, and to maintaining a safe environment for all users. If you have
          questions about this policy, reach out to our Grievance Officer at{" "}
          grievance@spicikles.com.
        </p>
      </LegalProse>
    </main>
  );
}
