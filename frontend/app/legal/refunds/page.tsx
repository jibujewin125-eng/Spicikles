import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cancellation, Refund & Transaction Dispute Policy | iSpice",
  description:
    "Policy governing bid cancellations, expression withdrawals, refunds, and dispute resolution on the iSpice marketplace.",
};

export default function RefundsPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold mb-6">
        Cancellation, Refund &amp; Transaction Dispute Policy
      </h1>
      <p className="text-sm text-muted-foreground mb-8">
        Last updated: August 28, 2026
      </p>

      <div className="prose prose-neutral dark:prose-invert max-w-none space-y-8">
        <section>
          <h2>1. Overview</h2>
          <p>
            iSpice is a marketplace that connects farmers, traders, and buyers.
            We help you find each other — we do <strong>not</strong> process
            payments, hold funds, or act as a party to any transaction between
            users. This policy explains what happens when things go wrong.
          </p>
        </section>

        <section>
          <h2>2. No Payment Processing</h2>
          <p>
            iSpice does <strong>not</strong> currently process payments between
            users. There is no integrated payment gateway, escrow service, or
            platform wallet. All payment arrangements — including method,
            timing, and terms — are made directly between the parties involved.
          </p>
          <p>
            iSpice does <strong>not</strong> charge platform fees, commissions,
            or transaction fees at this time. If fees are
            introduced in the future, users will be notified at least 30 days in advance via email.
          </p>
        </section>

        <section>
          <h2>3. iSpice Is Not a Party to Transactions</h2>
          <p>
            When a farmer and a trader agree on a deal through iSpice, the
            resulting transaction is a private agreement between those parties.
            iSpice is <strong>not</strong> a seller, buyer, agent, broker, or
            guarantor of any transaction.
          </p>
          <p>
            This means:
          </p>
          <ul>
            <li>iSpice cannot issue refunds on behalf of other users</li>
            <li>
              iSpice is not responsible for non-payment, late payment, or
              payment disputes
            </li>
            <li>
              iSpice does not inspect, certify, or guarantee the quality,
              quantity, or condition of produce
            </li>
            <li>
              iSpice does not mediate financial disputes unless both parties
              request and consent to mediation
            </li>
          </ul>
        </section>

        <section>
          <h2>4. Bid Cancellation by Traders</h2>
          <p>
            Traders may withdraw or modify a bid before a farmer has expressed
            interest. Once a farmer has expressed interest and both parties have
            begun communicating, the trader should honour the bid unless both
            parties agree to cancel.
          </p>
          <p>
            iSpice is not responsible for losses arising from a trader&apos;s
            decision to withdraw or fail to honour a bid.
          </p>
        </section>

        <section>
          <h2>5. Expression Withdrawal by Farmers</h2>
          <p>
            Farmers may withdraw their expression of interest in a bid at any
            time before a binding agreement is reached. iSpice does not
            guarantee that any expression of interest will result in a
            transaction.
          </p>
        </section>

        <section>
          <h2>6. Disputes Between Users</h2>
          <p>
            Any dispute arising from a transaction on iSpice — including
            disagreements about quality, quantity, pricing, delivery, or
            payment — is between the parties involved. iSpice encourages
            users to communicate directly and resolve disputes in good faith.
          </p>
          <p>
            If both parties agree, iSpice may facilitate communication to help
            resolve a dispute, but iSpice is <strong>not</strong> obligated to
            do so and does not guarantee any particular outcome.
          </p>
        </section>

        <section>
          <h2>7. Account Issues</h2>
          <p>
            If your account is suspended or restricted, you will not be able to
            participate in marketplace activity during the restriction period.
            For information on account enforcement and the appeals process, see
            our{" "}
            <a href="/legal/suspension">Suspension &amp; Appeals</a> policy.
          </p>
          <p>
            If you believe your account has been compromised, contact us
            immediately at{" "}
            <a href="mailto:support@spicyin.com">
              support@spicyin.com
            </a>
            .
          </p>
        </section>

        <section>
          <h2>8. Fraud and Misrepresentation</h2>
          <p>
            If you believe you have been the victim of fraud or
            misrepresentation by another user, please report it to us at{" "}
            <a href="mailto:support@spicyin.com">
              support@spicyin.com
            </a>
            . While iSpice cannot guarantee a specific resolution, we may
            investigate and take appropriate enforcement action against
            accounts that violate our{" "}
            <a href="/legal/marketplace-standards">Community &amp; Marketplace Standards</a>
            .
          </p>
        </section>

        <section>
          <h2>9. Changes to This Policy</h2>
          <p>
            We may update this Policy from time to time. We will notify you of
            material changes by email and in-app notification. Continued use of the platform after changes
            take effect constitutes acceptance of the updated Policy.
          </p>
        </section>

        <section>
          <h2>10. Contact</h2>
          <p>
            Questions about this Policy? Reach us at{" "}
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
