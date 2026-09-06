import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service | iSpice",
  description:
    "Terms of Service for iSpice, the spice marketplace connecting farmers and traders.",
};

export default function TermsOfServicePage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="mb-2 text-3xl font-bold tracking-tight">Terms of Service</h1>
      <p className="mb-8 text-sm text-muted-foreground">
        Last updated: August 28, 2026
      </p>

      <div className="space-y-8 text-base leading-relaxed">
        <section>
          <h2 className="mb-3 text-xl font-semibold">1. Acceptance of Terms</h2>
          <p>
            By accessing or using iSpice (&quot;the Service&quot;), you agree to
            be bound by these Terms of Service. If you do not agree to these
            terms, do not use the Service. These terms constitute a legally
            binding agreement between you and JForge labs
            (&quot;iSpice&quot;, &quot;we&quot;, &quot;us&quot;, or
            &quot;our&quot;).
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">2. Who We Are</h2>
          <p>
            iSpice is an online marketplace that connects spice farmers with
            traders and dealers. We act as an intermediary platform — we are
            <strong> not</strong> a direct seller, buyer, broker, logistics
            provider, or payment processor. We do not take possession of,
            ship, or process payments for any goods traded on the platform.
          </p>
          <p className="mt-2">
            JForge labs<br />
            Kerala, India<br />
            Kochi, Kerala, 682001<br />
            India
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">3. Eligibility</h2>
          <ul className="list-disc space-y-1 pl-6">
            <li>You must be at least 18 years of age to use iSpice.</li>
            <li>
              You must have the legal capacity to enter into binding
              agreements under applicable law.
            </li>
            <li>
              You must provide accurate and complete registration
              information.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">4. Accounts</h2>
          <p>
            To use certain features, you must create an account using your
            email address and a password. You will be assigned a role —
            either <strong>Farmer</strong> or <strong>Trader</strong> — which
            determines the features available to you.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>
              You are responsible for maintaining the confidentiality of your
              credentials.
            </li>
            <li>
              You must notify us immediately of any unauthorized use of your
              account.
            </li>
            <li>
              You may deactivate your account at any time through your
              account settings.
            </li>
            <li>
              You may also request full account deletion by contacting us at
              support@spicyin.com. We will process deletion requests in
              accordance with applicable law.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            5. Platform Features
          </h2>
          <p>
            iSpice provides the following features to facilitate trade
            between participants:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>
              <strong>Listings &amp; Bids:</strong> Farmers can list spices
              for sale; traders can place bids on those listings.
            </li>
            <li>
              <strong>Expressions of Interest:</strong> Users can indicate
              interest in specific products or listings.
            </li>
            <li>
              <strong>Messaging:</strong> Direct communication between
              farmers and traders.
            </li>
            <li>
              <strong>Market Rates:</strong> Reference prices for various
              spices.
            </li>
            <li>
              <strong>Profit Calculator:</strong> A tool to estimate
              margins and profitability.
            </li>
            <li>
              <strong>Calendar:</strong> A scheduling and planning tool
              for trade activities.
            </li>
          </ul>
          <p className="mt-2">
            These features are provided for informational and communicative
            purposes. They do not constitute a binding offer, acceptance, or
            contract between users.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            6. No Transactions by iSpice
          </h2>
          <p>
            iSpice is <strong>not a party</strong> to any agreement,
            transaction, or dispute between farmers and traders on the
            platform. We do not:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>
              Process payments between users. No payment processing is
              currently active on the platform.
            </li>
            <li>
              Provide delivery, shipping, or logistics services.
            </li>
            <li>
              Guarantee the quality, safety, legality, or availability of
              any products listed.
            </li>
            <li>
              Guarantee that any user will complete a transaction.
            </li>
          </ul>
          <p className="mt-2">
            All transactions, negotiations, payment arrangements, and
            deliveries are solely between the participating users. You
            transact at your own risk.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            7. Your Content
          </h2>
          <p>
            You retain full ownership of any content you post on iSpice,
            including listings, messages, images, and other materials
            (&quot;Your Content&quot;).
          </p>
          <p className="mt-2">
            By posting content on iSpice, you grant us a limited,
            non-exclusive, royalty-free license to use, display, reproduce,
            and distribute Your Content solely for the purpose of operating,
            maintaining, and improving the Service.
          </p>
          <p className="mt-2">
            This license ends when you delete your content or your account,
            except where retention is required by law or for reasonable
            operational purposes (such as backup copies).
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            8. Prohibited Conduct
          </h2>
          <p>You agree not to:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>
              Use the Service for any unlawful purpose or in violation of
              any applicable law.
            </li>
            <li>
              Post false, misleading, or fraudulent listings or information.
            </li>
            <li>
              Impersonate another person or entity.
            </li>
            <li>
              Interfere with or disrupt the integrity or performance of
              the Service.
            </li>
            <li>
              Attempt to gain unauthorized access to the Service or its
              related systems.
            </li>
            <li>
              Scrape, crawl, or use automated means to access the Service
              without our written permission.
            </li>
            <li>
              Circumvent any content restriction or access control
              measure.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            9. Disclaimers
          </h2>
          <p>
            The Service is provided on an &quot;as is&quot; and &quot;as
            available&quot; basis. To the fullest extent permitted by law,
            iSpice disclaims all warranties, express or implied, including
            but not limited to implied warranties of merchantability,
            fitness for a particular purpose, and non-infringement.
          </p>
          <p className="mt-2">
            We do not warrant that the Service will be uninterrupted,
            error-free, or secure, or that any defects will be corrected.
            We are not responsible for the conduct, content, or
            transactions of any user.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            10. Limitation of Liability
          </h2>
          <p>
            To the maximum extent permitted by applicable law, iSpice, its
            directors, employees, and agents shall not be liable for any
            indirect, incidental, special, consequential, or punitive
            damages, or any loss of profits or revenues, whether incurred
            directly or indirectly, arising from:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Your use of or inability to use the Service.</li>
            <li>
              Any transaction, dispute, or interaction between users of the
              platform.
            </li>
            <li>Any unauthorized access to your data.</li>
            <li>Any errors or omissions in any content on the Service.</li>
          </ul>
          <p className="mt-2">
            In no event shall our total aggregate liability exceed [ONE
            THOUSAND INDIAN RUPEES (₹1,000)] or the amount you paid us in
            the twelve (12) months preceding the claim, whichever is
            greater.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">11. Indemnification</h2>
          <p>
            You agree to indemnify, defend, and hold harmless iSpice and its
            officers, directors, employees, and agents from any claims,
            liabilities, damages, losses, and expenses (including reasonable
            legal fees) arising from:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Your use of the Service.</li>
            <li>Your violation of these Terms.</li>
            <li>
              Your violation of any rights of a third party, including
              another user.
            </li>
            <li>Any content you submit or post on the Service.</li>
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            12. Disputes Between Users
          </h2>
          <p>
            iSpice is not responsible for resolving disputes between farmers
            and traders. If a dispute arises between you and another user,
            you release iSpice from any claims, demands, and damages arising
            out of or in any way connected with such dispute.
          </p>
          <p className="mt-2">
            We encourage users to communicate through the platform&apos;s
            messaging feature to resolve disagreements directly.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            13. Intellectual Property
          </h2>
          <p>
            The Service, including its design, code, branding, logos, and
            documentation, is the intellectual property of iSpice and is
            protected by applicable copyright, trademark, and other
            intellectual property laws. You may not copy, modify,
            distribute, or reverse-engineer any part of the Service without
            our prior written consent.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">14. Termination</h2>
          <p>
            We reserve the right to suspend or terminate your access to the
            Service at our discretion, without prior notice, for conduct
            that we believe violates these Terms or is harmful to other
            users, us, or third parties, or for any other reason.
          </p>
          <p className="mt-2">
            Upon termination, your right to use the Service ceases
            immediately. Sections of these Terms that by their nature
            should survive termination will survive, including but not
            limited to disclaimers, limitation of liability,
            indemnification, and governing law.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">
            15. Changes to These Terms
          </h2>
          <p>
            We may update these Terms from time to time. When we make
            material changes, we will notify you by email or by posting a
            notice on the Service prior to the change becoming effective.
            Your continued use of the Service after the effective date of
            any changes constitutes your acceptance of the updated Terms.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">16. Governing Law</h2>
          <p>
            These Terms shall be governed by and construed in accordance
            with the laws of India, specifically the laws of the state of
            <strong> Kerala</strong>, without regard to its conflict of law
            principles.
          </p>
          <p className="mt-2">
            Any disputes arising out of or relating to these Terms or the
            Service shall be subject to the exclusive jurisdiction of the
            courts located in Kochi, Kerala, India.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">17. Severability</h2>
          <p>
            If any provision of these Terms is found to be unenforceable or
            invalid, that provision shall be limited or eliminated to the
            minimum extent necessary so that these Terms shall otherwise
            remain in full force and effect.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">18. Entire Agreement</h2>
          <p>
            These Terms, together with our Privacy Policy, constitute the
            entire agreement between you and iSpice regarding the use of
            the Service and supersede all prior agreements and
            understandings.
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold">19. Contact Us</h2>
          <p>
            If you have any questions about these Terms, please contact us
            at:
          </p>
          <p className="mt-2">
            JForge labs<br />
            Kerala, India<br />
            Kochi, Kerala, 682001<br />
            India<br />
            Email: support@spicyin.com
          </p>
        </section>
      </div>
    </main>
  );
}
