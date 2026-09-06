import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Age & Children's Safety Policy | iSpice",
  description:
    "Learn about our minimum age requirements and how we protect children's safety under the DPDP Act.",
};

export default function AgePolicyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="mb-6 text-3xl font-bold sm:text-4xl">
        Age & Children&apos;s Safety Policy
      </h1>

      <p className="mb-4 text-sm text-muted-foreground">
        Last updated: August 28, 2026
      </p>

      <section className="space-y-6">
        <h2 className="text-xl font-semibold">1. Minimum Age Requirement</h2>
        <p>
          iSpice is not intended for anyone under the age of 18. By using our
          platform, you confirm that you are at least 18 years old. We do not
          knowingly allow anyone under 18 to create an account or use our
          services.
        </p>

        <h2 className="text-xl font-semibold">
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

        <h2 className="text-xl font-semibold">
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

        <h2 className="text-xl font-semibold">
          4. Parental Requests
        </h2>
        <p>
          If you are a parent or legal guardian and believe your child under 18
          has used iSpice or provided personal information on our platform,
          please contact us at:
        </p>
        <p className="rounded-lg bg-muted p-4 font-medium">
          📧 grievance@spicyin.com
        </p>
        <p>
          We will promptly investigate and take appropriate action, including
          deletion of any data associated with the child&apos;s account.
        </p>

        <h2 className="text-xl font-semibold">
          5. Account Removal
        </h2>
        <p>
          If we become aware that a user is under 18, or if we discover that
          personal data of a child has been collected through our platform, we
          will:
        </p>
        <ul className="list-disc space-y-2 pl-6">
          <li>Immediately suspend the associated account</li>
          <li>Delete all personal data related to the child</li>
          <li>Notify the parent or guardian if they have contacted us</li>
          <li>Permanently terminate the account</li>
        </ul>

        <h2 className="text-xl font-semibold">
          6. Our Commitment
        </h2>
        <p>
          Protecting children online is a serious responsibility. iSpice is
          committed to complying with all applicable laws, including the DPDP
          Act, and to maintaining a safe environment for all users. If you have
          questions about this policy, reach out to our Grievance Officer at{" "}
          grievance@spicyin.com.
        </p>
      </section>
    </main>
  );
}
