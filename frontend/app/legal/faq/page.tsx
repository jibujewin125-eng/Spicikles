"use client";

import { useState } from "react";
import { LegalHeader } from "@/components/legal/LegalProse";

interface FAQItem {
  question: string;
  answer: string;
}

interface FAQCategory {
  title: string;
  items: FAQItem[];
}

const faqData: FAQCategory[] = [
  {
    title: "General",
    items: [
      {
        question: "What is Spicikles?",
        answer:
          "Spicikles is a digital marketplace platform that connects spice farmers, traders, and buyers. We provide the infrastructure for listing, discovering, and negotiating spice transactions — acting as an intermediary, not a seller.",
      },
      {
        question: "Who can use Spicikles?",
        answer:
          "Spicikles is designed for spice farmers and traders/dealers. All users must be at least 18 years of age to create an account.",
      },
      {
        question: "Is Spicikles a marketplace or a seller?",
        answer:
          "Spicikles is a marketplace and intermediary. We do not sell products, own listed inventory, or participate in transactions as a buyer or seller.",
      },
      {
        question: "Does Spicikles own the products listed on the platform?",
        answer:
          "No. All products listed on Spicikles are owned by the individual farmers or traders who post them. Spicikles does not take possession of, or title to, any goods.",
      },
      {
        question: "Does Spicikles guarantee product quality?",
        answer:
          "No. Spicikles does not inspect, certify, or guarantee the quality of any products listed on the platform. All quality assessments are the responsibility of the transacting parties.",
      },
      {
        question: "Does Spicikles set prices?",
        answer:
          "No. Prices are set entirely by the users. Farmers and traders negotiate directly through our bid and interest system. Spicikles has no role in price determination.",
      },
      {
        question: "Can farmers contact traders directly?",
        answer:
          "Yes. Once a farmer expresses interest in a trader's bid, both parties gain access to an in-app messaging system to communicate and coordinate.",
      },
      {
        question: "Can traders contact farmers directly?",
        answer:
          "Yes. After a farmer expresses interest in a trader's bid, the trader can initiate contact through the messaging system.",
      },
      {
        question: "Can I negotiate prices on Spicikles?",
        answer:
          "Yes. The platform's messaging system is designed to facilitate negotiation between buyers and sellers. All terms, including price, are agreed upon between the parties.",
      },
    ],
  },
  {
    title: "Privacy & Data",
    items: [
      {
        question: "What data does Spicikles collect?",
        answer:
          "During registration we collect your name, email address, password, and role (farmer or trader). Traders additionally provide a store name, trading zone, business address, and business type.",
      },
      {
        question: "Why do you need my email address?",
        answer:
          "Your email is used for account authentication (login), account recovery, and essential platform communications. It is never shared or sold.",
      },
      {
        question: "Does Spicikles collect my phone number?",
        answer:
          "No. Spicikles does not collect, store, or process phone numbers at any time.",
      },
      {
        question: "Does Spicikles track my exact location?",
        answer:
          "No. Farmers: approximate browser geolocation is used in-session for zone selection and is never stored on our servers. Traders: for map discovery we store only what the feature needs — either a pin rounded to roughly 100 metres, or a city-level area you type in (never your live GPS position).",
      },
      {
        question: "Can other users see my location?",
        answer:
          "Traders: other signed-in users can see your approximate area marker, your city and state, and the landmark note you wrote (e.g. \"about 4 km from Kottayam railway station\") — never a street-level position, and the map is not visible to anonymous visitors. Farmers: your location is not publicly displayed.",
      },
      {
        question: "How does the city-level location for traders work?",
        answer:
          "A trader types the name of a city and optionally a landmark note. We resolve the name server-side through the free OpenStreetMap (Nominatim) geocoding service and store only the city-level area — about a square kilometre. The trader can update or remove it at any time, and it is deleted with the account.",
      },
      {
        question: "Can I control who sees my profile?",
        answer:
          "Yes. Spicikles provides a discoverable toggle in your privacy settings. When disabled, your profile will not appear in public search or discovery results.",
      },
      {
        question: "Does Spicikles sell my data?",
        answer:
          "No. Spicikles does not sell, rent, or trade personal data to any third party for marketing or any other purpose.",
      },
      {
        question: "Which third-party services does Spicikles use?",
        answer:
          "We use Supabase for database hosting and authentication, the free OpenStreetMap (Nominatim) geocoding service to translate typed city names into areas, and OpenRouter for AI-powered market insights. None of these receives personally identifiable information with those requests.",
      },
      {
        question: "How long is my data retained?",
        answer:
          "Your data is retained for as long as your account is active. After account deletion, data is removed from active systems within a reasonable period, subject to backup expiration cycles.",
      },
      {
        question: "Can I delete my account?",
        answer:
          "Yes. You can delete your account from the settings page. This process anonymizes your data rather than performing a hard delete, to preserve the integrity of transaction records.",
      },
      {
        question: "Does Spicikles use cookies?",
        answer:
          "Yes. Spicikles uses two HttpOnly cookies for authentication, one cookie for theme preference, and a geolocation cache entry for zone convenience. No tracking or advertising cookies are used.",
      },
      {
        question: "Does Spicikles use analytics or tracking?",
        answer:
          "No. Spicikles does not integrate any third-party analytics, tracking pixels, or advertising tools.",
      },
      {
        question: "How does the AI feature work?",
        answer:
          "Our AI assistant provides general market insights and trend summaries. It does not receive or process any personally identifiable information from your account.",
      },
      {
        question: "Is my data encrypted?",
        answer:
          "Yes. Passwords are hashed with bcrypt before storage. Session tokens use signed JWTs. All data is transmitted over HTTPS in production environments.",
      },
      {
        question: "What happens in a security incident?",
        answer:
          "In the event of a data breach or security incident, affected users will be notified promptly. Please report incidents immediately to security@spicikles.com.",
      },
    ],
  },
  {
    title: "Marketplace",
    items: [
      {
        question: "How do I create a listing?",
        answer:
          "Traders create listings (bids) through the trader dashboard. Bids specify the spice type, quantity, and offered price. Once published, they become visible to farmers.",
      },
      {
        question: "How do I make an offer?",
        answer:
          "Farmers browse active trader bids and express interest in those that match their supply. This initiates a direct messaging channel between the farmer and trader.",
      },
      {
        question: "Can I cancel a listing or bid?",
        answer:
          "Yes. You may cancel a listing or withdraw interest at any time before the other party has accepted the transaction.",
      },
      {
        question: "What happens after a bid is accepted?",
        answer:
          "Once both parties confirm, they coordinate all remaining details — including quantity confirmation, packaging, and delivery — through the in-app messaging system.",
      },
      {
        question: "Does Spicikles process payments?",
        answer:
          "No. Spicikles does not currently process, hold, or escrow any payments. All financial transactions are arranged directly between the parties.",
      },
      {
        question: "Does Spicikles handle delivery?",
        answer:
          "No. Delivery logistics are arranged entirely between the farmer and the trader. Spicikles does not offer shipping, logistics, or fulfillment services.",
      },
      {
        question: "What if there is a dispute?",
        answer:
          "Disputes are between the transacting parties. Spicikles may, at its discretion, assist with mediation or provide communication tools, but is not a party to any transaction.",
      },
      {
        question: "How do I report a user?",
        answer:
          "You can report a user by contacting our support team at support@spicikles.com or by using the grievance reporting feature in your account settings.",
      },
    ],
  },
  {
    title: "Security",
    items: [
      {
        question: "How can I secure my account?",
        answer:
          "Use a strong, unique password during registration. Enable two-factor authentication (2FA) in your account settings for an additional layer of security.",
      },
      {
        question: "What should I do if my account is compromised?",
        answer:
          "Change your password immediately from the settings page. Then contact our support team at support@spicikles.com so we can secure your account and investigate.",
      },
      {
        question: "How do I report a suspicious user?",
        answer:
          "Report suspicious activity or users by emailing support@spicikles.com with a description of the behavior and any relevant screenshots or details.",
      },
      {
        question: "How do I report a security vulnerability?",
        answer:
          "If you discover a security vulnerability, please report it responsibly to security@spicikles.com. Do not disclose vulnerabilities publicly until we have had a chance to address them.",
      },
    ],
  },
  {
    title: "Contact & Support",
    items: [
      {
        question: "How do I contact Spicikles support?",
        answer:
          "You can reach our support team at support@spicikles.com. We aim to respond to all inquiries within 2 business days.",
      },
      {
        question: "Who do I contact about privacy concerns?",
        answer:
          "For any privacy-related questions, data requests, or concerns, please contact our privacy team at privacy@spicikles.com.",
      },
      {
        question: "How do I file a legal complaint?",
        answer:
          "For formal legal complaints or grievances, please email grievance@spicikles.com with the relevant details and supporting documentation.",
      },
      {
        question: "How do I appeal an account suspension?",
        answer:
          "To appeal a suspension or ban, contact support@spicikles.com with your account details and a description of why you believe the action was taken in error.",
      },
    ],
  },
];

function FAQItemComponent({ item }: { item: FAQItem }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border-b border-border/60 last:border-b-0">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between py-4 text-left text-[0.95rem] font-medium text-foreground transition-colors hover:text-primary"
        aria-expanded={isOpen}
      >
        <span className="pr-4">{item.question}</span>
        <svg
          className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      <div
        className={`overflow-hidden transition-all duration-200 ${
          isOpen ? "max-h-96 pb-4" : "max-h-0"
        }`}
      >
        <p className="text-[0.95rem] leading-relaxed text-muted-foreground">
          {item.answer}
        </p>
      </div>
    </div>
  );
}

export default function FAQPage() {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div>
        <LegalHeader
          title="Frequently Asked Questions"
          intro="Everything you need to know about Spicikles, privacy, and the marketplace."
        />

        <nav className="mb-8 flex flex-wrap gap-2" aria-label="FAQ categories">
          {faqData.map((category) => (
            <button
              key={category.title}
              onClick={() =>
                setActiveCategory(
                  activeCategory === category.title ? null : category.title
                )
              }
              className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                activeCategory === category.title
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground"
              }`}
            >
              {category.title}
            </button>
          ))}
        </nav>

        <div className="space-y-8">
          {faqData
            .filter(
              (category) => !activeCategory || category.title === activeCategory
            )
            .map((category) => (
              <section key={category.title}>
                <h2 className="mb-4 font-sans text-lg font-semibold text-foreground">
                  {category.title}
                </h2>
                <div className="divide-y divide-border/60">
                  {category.items.map((item) => (
                    <FAQItemComponent key={item.question} item={item} />
                  ))}
                </div>
              </section>
            ))}
        </div>
      </div>
    </main>
  );
}
