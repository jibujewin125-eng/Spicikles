import { Metadata } from "next";
import { LegalHeader, LegalProse, LegalCallout } from "@/components/legal/LegalProse";

export const metadata: Metadata = {
  title: "User Content & Intellectual Property Policy | Spicikles",
  description:
    "Understand your rights and responsibilities when posting content on Spicikles, including IP ownership and takedown procedures.",
};

export default function UserContentPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <LegalHeader title="User Content & Intellectual Property Policy" date="Last updated: August 28, 2026" />

      <LegalProse>
        <h2>1. You Own Your Content</h2>
        <p>
          Any content you create, upload, or share on Spicikles belongs to you.
          This includes your listings, photos, messages, reviews, and any other
          material you post. We do not claim ownership of your content.
        </p>

        <h2>2. Limited License to Spicikles</h2>
        <p>
          By posting content on our platform, you grant Spicikles a limited,
          non-exclusive, royalty-free license to use, display, reproduce, and
          distribute your content solely for the purpose of operating and
          improving our services. This license:
        </p>
        <ul>
          <li>Only applies to content you make publicly visible</li>
          <li>Does not give us ownership of your content</li>
          <li>Ends when you delete your content or account</li>
          <li>Is only used to provide and promote the Spicikles platform</li>
        </ul>

        <h2>3. Content Moderation</h2>
        <p>
          Spicikles reserves the right to moderate, review, and remove content that
          violates our Terms of Service or Community Guidelines. We may:
        </p>
        <ul>
          <li>Remove content that violates our policies</li>
          <li>Edit or blur content that may be inappropriate</li>
          <li>Suspend accounts that repeatedly post violating content</li>
          <li>Report illegal content to law enforcement when required</li>
        </ul>
        <p>
          Content moderation is applied consistently and without bias. We do not
          pre-screen all content but act on reports and flagged material.
        </p>

        <h2>4. Takedown Procedures</h2>
        <p>
          If you believe your content has been wrongly removed or that someone
          else&apos;s content infringes on your rights, you may:
        </p>
        <ul>
          <li>Contact our support team to request a review</li>
          <li>Provide evidence of ownership or rights</li>
          <li>File a formal takedown request</li>
        </ul>
        <p>
          We aim to respond to takedown requests within 30 business days.
        </p>

        <h2>5. Copyright Complaints</h2>
        <p>
          If you believe your copyrighted work has been used on Spicikles without
          authorization, please send a detailed complaint including:
        </p>
        <ul>
          <li>Description of the copyrighted work</li>
          <li>URL of the infringing content on Spicikles</li>
          <li>Your contact information</li>
          <li>A statement of good faith belief</li>
          <li>Your physical or electronic signature</li>
        </ul>
        <LegalCallout>
          📧 ip@spicikles.com
        </LegalCallout>

        <h2>6. Prohibited Content</h2>
        <p>You must not post content that:</p>
        <ul>
          <li>Infringes on someone else&apos;s intellectual property</li>
          <li>Contains malware, spam, or deceptive material</li>
          <li>Is illegal, harmful, or violates applicable laws</li>
          <li>Is defamatory, obscene, or threatening</li>
          <li>Violates the privacy of others</li>
          <li>Constitutes hate speech or promotes discrimination</li>
        </ul>

        <h2>7. No Permanent Ownership Claim</h2>
        <p>
          Spicikles does not acquire permanent rights to your content. You may
          delete your content at any time. Once deleted, we will stop displaying
          it, though copies may persist temporarily in backup systems. We will
          never sell or distribute your content to third parties without your
          explicit consent.
        </p>
      </LegalProse>
    </main>
  );
}
