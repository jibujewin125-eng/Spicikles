"use client";

import { useState } from "react";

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
        question: "What is iSpice?",
        answer:
          "iSpice is a digital marketplace platform that connects spice farmers, traders, and buyers. We provide the infrastructure for listing, discovering, and negotiating spice transactions — acting as an intermediary, not a seller.",
      },
      {
        question: "Who can use iSpice?",
        answer:
          "iSpice is designed for spice farmers and traders/dealers. All users must be at least 18 years of age to create an account.",
      },
      {
        question: "Is iSpice a marketplace or a seller?",
        answer:
          "iSpice is a marketplace and intermediary. We do not sell products, own listed inventory, or participate in transactions as a buyer or seller.",
      },
      {
        question: "Does iSpice own the products listed on the platform?",
        answer:
          "No. All products listed on iSpice are owned by the individual farmers or traders who post them. iSpice does not take possession of, or title to, any goods.",
      },
      {
        question: "Does iSpice guarantee product quality?",
        answer:
          "No. iSpice does not inspect, certify, or guarantee the quality of any products listed on the platform. All quality assessments are the responsibility of the transacting parties.",
      },
      {
        question: "Does iSpice set prices?",
        answer:
          "No. Prices are set entirely by the users. Farmers and traders negotiate directly through our bid and interest system. iSpice has no role in price determination.",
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
        question: "Can I negotiate prices on iSpice?",
        answer:
          "Yes. The platform's messaging system is designed to facilitate negotiation between buyers and sellers. All terms, including price, are agreed upon between the parties.",
      },
    ],
  },
  {
    title: "Privacy & Data",
    items: [
      {
        question: "What data does iSpice collect?",
        answer:
          "During registration we collect your name, email address, password, and role (farmer or trader). Traders additionally provide a store name, trading zone, business address, and business type.",
      },
      {
        question: "Why do you need my email address?",
        answer:
          "Your email is used for account authentication (login), account recovery, and essential platform communications. It is never shared or sold.",
      },
      {
        question: "Does iSpice collect my phone number?",
        answer:
          "No. iSpice does not collect, store, or process phone numbers at any time.",
      },
      {
        question: "Does iSpice track my exact location?",
        answer:
          "No. We may request approximate location through your browser's geolocation API to assist with zone selection. This data is processed in-session and is not stored on our servers.",
      },
      {
        question: "Can other users see my location?",
        answer:
          "Traders: Your approximate zone or district may be visible on your profile to help with discovery. Farmers: Your location is not publicly displayed to other users.",
      },
      {
        question: "Can I control who sees my profile?",
        answer:
          "Yes. iSpice provides a discoverable toggle in your privacy settings. When disabled, your profile will not appear in public search or discovery results.",
      },
      {
        question: "Does iSpice sell my data?",
        answer:
          "No. iSpice does not sell, rent, or trade personal data to any third party for marketing or any other purpose.",
      },
      {
        question: "Which third-party services does iSpice use?",
        answer:
          "We use Supabase for database hosting and authentication, and OpenRouter for AI-powered market insights. OpenRouter does not receive any personally identifiable information.",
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
        question: "Does iSpice use cookies?",
        answer:
          "Yes. iSpice uses two HttpOnly cookies for authentication, one cookie for theme preference, and a geolocation cache entry for zone convenience. No tracking or advertising cookies are used.",
      },
      {
        question: "Does iSpice use analytics or tracking?",
        answer:
          "No. iSpice does not integrate any third-party analytics, tracking pixels, or advertising tools.",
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
          "In the event of a data breach or security incident, affected users will be notified promptly. Please report incidents immediately to security@spicyin.com.",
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
        question: "Does iSpice process payments?",
        answer:
          "No. iSpice does not currently process, hold, or escrow any payments. All financial transactions are arranged directly between the parties.",
      },
      {
        question: "Does iSpice handle delivery?",
        answer:
          "No. Delivery logistics are arranged entirely between the farmer and the trader. iSpice does not offer shipping, logistics, or fulfillment services.",
      },
      {
        question: "What if there is a dispute?",
        answer:
          "Disputes are between the transacting parties. iSpice may, at its discretion, assist with mediation or provide communication tools, but is not a party to any transaction.",
      },
      {
        question: "How do I report a user?",
        answer:
          "You can report a user by contacting our support team at support@spicyin.com or by using the grievance reporting feature in your account settings.",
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
          "Change your password immediately from the settings page. Then contact our support team at support@spicyin.com so we can secure your account and investigate.",
      },
      {
        question: "How do I report a suspicious user?",
        answer:
          "Report suspicious activity or users by emailing support@spicyin.com with a description of the behavior and any relevant screenshots or details.",
      },
      {
        question: "How do I report a security vulnerability?",
        answer:
          "If you discover a security vulnerability, please report it responsibly to security@spicyin.com. Do not disclose vulnerabilities publicly until we have had a chance to address them.",
      },
    ],
  },
  {
    title: "Contact & Support",
    items: [
      {
        question: "How do I contact iSpice support?",
        answer:
          "You can reach our support team at support@spicyin.com. We aim to respond to all inquiries within 2 business days.",
      },
      {
        question: "Who do I contact about privacy concerns?",
        answer:
          "For any privacy-related questions, data requests, or concerns, please contact our privacy team at privacy@spicyin.com.",
      },
      {
        question: "How do I file a legal complaint?",
        answer:
          "For formal legal complaints or grievances, please email grievance@spicyin.com with the relevant details and supporting documentation.",
      },
      {
        question: "How do I appeal an account suspension?",
        answer:
          "To appeal a suspension or ban, contact support@spicyin.com with your account details and a description of why you believe the action was taken in error.",
      },
    ],
  },
];

function FAQItemComponent({ item }: { item: FAQItem }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border-b border-neutral-200 dark:border-neutral-700 last:border-b-0">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between py-4 text-left text-sm font-medium text-neutral-900 transition-colors hover:text-orange-600 dark:text-neutral-100 dark:hover:text-orange-400"
        aria-expanded={isOpen}
      >
        <span className="pr-4">{item.question}</span>
        <svg
          className={`h-5 w-5 shrink-0 text-neutral-500 transition-transform duration-200 dark:text-neutral-400 ${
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
        <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
          {item.answer}
        </p>
      </div>
    </div>
  );
}

export default function FAQPage() {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  return (
    <main className="min-h-screen bg-white px-4 py-16 dark:bg-neutral-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-12 text-center">
          <h1 className="text-3xl font-bold tracking-tight text-neutral-900 dark:text-white sm:text-4xl">
            Frequently Asked Questions
          </h1>
          <p className="mt-3 text-base text-neutral-600 dark:text-neutral-400">
            Everything you need to know about iSpice, privacy, and the marketplace.
          </p>
        </div>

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
                  ? "bg-orange-600 text-white"
                  : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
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
                <h2 className="mb-4 text-lg font-semibold text-neutral-900 dark:text-white">
                  {category.title}
                </h2>
                <div className="divide-y divide-neutral-200 rounded-lg border border-neutral-200 bg-neutral-50 dark:divide-neutral-700 dark:border-neutral-700 dark:bg-neutral-900">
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
