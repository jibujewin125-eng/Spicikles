import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Review & Rating Policy | iSpice",
  description:
    "Learn about our rules for writing and managing reviews and ratings on iSpice.",
};

export default function ReviewsPolicyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="mb-6 text-3xl font-bold sm:text-4xl">
        Review & Rating Policy
      </h1>

      <p className="mb-4 text-sm text-muted-foreground">
        Last updated: August 28, 2026
      </p>

      <section className="space-y-6">
        <h2 className="text-xl font-semibold">1. Genuine Experiences Only</h2>
        <p>
          Reviews on iSpice should reflect real, personal experiences. Every
          review must be written by someone who has actually interacted with the
          business, product, or service they are reviewing. Fake or misleading
          reviews undermine trust in our community.
        </p>

        <h2 className="text-xl font-semibold">
          2. No Buying or Selling Reviews
        </h2>
        <p>
          It is strictly prohibited to offer, accept, or solicit payment,
          discounts, or any other incentive in exchange for reviews. This
          includes:
        </p>
        <ul className="list-disc space-y-2 pl-6">
          <li>Businesses paying for positive reviews</li>
          <li>Users selling their reviews to businesses</li>
          <li>Offering free products or services in return for reviews</li>
          <li>Any form of review manipulation or artificially inflated ratings</li>
        </ul>

        <h2 className="text-xl font-semibold">
          3. No Retaliatory Reviews
        </h2>
        <p>
          Reviews should never be used as a weapon. Do not write a negative
          review as retaliation against a business for a dispute, personal
          disagreement, or to pressure them into a particular outcome. Reviews
          should honestly describe your experience, not serve as threats or
          leverage.
        </p>

        <h2 className="text-xl font-semibold">4. Our Moderation Rights</h2>
        <p>
          iSpice reserves the right to moderate, edit, or remove reviews that
          violate our policies. We may:
        </p>
        <ul className="list-disc space-y-2 pl-6">
          <li>Remove reviews that are fake, spam, or off-topic</li>
          <li>Edit reviews that contain prohibited language</li>
          <li>Flag reviews for investigation based on user reports</li>
          <li>Disclose when reviews have been moderated</li>
        </ul>
        <p>
          We aim to maintain a fair and transparent moderation process. Our team
          reviews flagged content based on evidence and community reports.
        </p>

        <h2 className="text-xl font-semibold">5. Evidence-Based Removal</h2>
        <p>
          Reviews are not removed simply because a business requests it. We
          require evidence that a review violates our policies. This includes:
        </p>
        <ul className="list-disc space-y-2 pl-6">
          <li>Proof that the reviewer did not have the experience described</li>
          <li>Evidence of review manipulation or fraud</li>
          <li>Documentation of policy violations</li>
          <li>Legal requirements for removal</li>
        </ul>
        <p>
          If a review is removed, we will inform the reviewer of the reason and
          provide an opportunity to correct the issue if possible.
        </p>

        <h2 className="text-xl font-semibold">6. Conflict of Interest Rules</h2>
        <p>
          You must disclose any conflict of interest when writing a review. This
          includes:
        </p>
        <ul className="list-disc space-y-2 pl-6">
          <li>If you are affiliated with the business being reviewed</li>
          <li>If you are a competitor of the business</li>
          <li>If you have a personal relationship with the business owner</li>
          <li>If you received the product or service for free</li>
          <li>If you are being paid or compensated in any way</li>
        </ul>
        <p>
          Undisclosed conflicts of interest are a violation of this policy and
          may result in removal of the review and account restrictions.
        </p>
      </section>

      <section className="mt-8 space-y-4">
        <h2 className="text-xl font-semibold">7. Contact</h2>
        <p>
          Questions about this Policy? Reach us at{" "}
          <a href="mailto:support@spicyin.com">support@spicyin.com</a>.
        </p>
      </section>
    </main>
  );
}
