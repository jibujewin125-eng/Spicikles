import { Metadata } from "next";
import { LegalHeader, LegalProse } from "@/components/legal/LegalProse";

export const metadata: Metadata = {
  title: "Review & Rating Policy | Spicikles",
  description:
    "Learn about our rules for writing and managing reviews and ratings on Spicikles.",
};

export default function ReviewsPolicyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <LegalHeader title="Review & Rating Policy" date="Last updated: August 28, 2026" />

      <LegalProse>
        <h2>1. Genuine Experiences Only</h2>
        <p>
          Reviews on Spicikles should reflect real, personal experiences. Every
          review must be written by someone who has actually interacted with the
          business, product, or service they are reviewing. Fake or misleading
          reviews undermine trust in our community.
        </p>

        <h2>
          2. No Buying or Selling Reviews
        </h2>
        <p>
          It is strictly prohibited to offer, accept, or solicit payment,
          discounts, or any other incentive in exchange for reviews. This
          includes:
        </p>
        <ul>
          <li>Businesses paying for positive reviews</li>
          <li>Users selling their reviews to businesses</li>
          <li>Offering free products or services in return for reviews</li>
          <li>Any form of review manipulation or artificially inflated ratings</li>
        </ul>

        <h2>
          3. No Retaliatory Reviews
        </h2>
        <p>
          Reviews should never be used as a weapon. Do not write a negative
          review as retaliation against a business for a dispute, personal
          disagreement, or to pressure them into a particular outcome. Reviews
          should honestly describe your experience, not serve as threats or
          leverage.
        </p>

        <h2>4. Our Moderation Rights</h2>
        <p>
          Spicikles reserves the right to moderate, edit, or remove reviews that
          violate our policies. We may:
        </p>
        <ul>
          <li>Remove reviews that are fake, spam, or off-topic</li>
          <li>Edit reviews that contain prohibited language</li>
          <li>Flag reviews for investigation based on user reports</li>
          <li>Disclose when reviews have been moderated</li>
        </ul>
        <p>
          We aim to maintain a fair and transparent moderation process. Our team
          reviews flagged content based on evidence and community reports.
        </p>

        <h2>5. Evidence-Based Removal</h2>
        <p>
          Reviews are not removed simply because a business requests it. We
          require evidence that a review violates our policies. This includes:
        </p>
        <ul>
          <li>Proof that the reviewer did not have the experience described</li>
          <li>Evidence of review manipulation or fraud</li>
          <li>Documentation of policy violations</li>
          <li>Legal requirements for removal</li>
        </ul>
        <p>
          If a review is removed, we will inform the reviewer of the reason and
          provide an opportunity to correct the issue if possible.
        </p>

        <h2>6. Conflict of Interest Rules</h2>
        <p>
          You must disclose any conflict of interest when writing a review. This
          includes:
        </p>
        <ul>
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

        <section>
          <h2>7. Contact</h2>
          <p>
            Questions about this Policy? Reach us at{" "}
            <a href="mailto:support@spicikles.com">support@spicikles.com</a>.
          </p>
        </section>
      </LegalProse>
    </main>
  );
}
