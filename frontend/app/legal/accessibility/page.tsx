import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Accessibility Statement | iSpice",
  description:
    "Learn about our commitment to making iSpice accessible to all users.",
};

export default function AccessibilityPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="mb-6 text-3xl font-bold sm:text-4xl">
        Accessibility Statement
      </h1>

      <p className="mb-4 text-sm text-muted-foreground">
        Last updated: August 28, 2026
      </p>

      <section className="space-y-6">
        <h2 className="text-xl font-semibold">1. Our Commitment</h2>
        <p>
          iSpice is committed to making our platform accessible to the widest
          possible audience, including people with disabilities. We believe
          everyone should be able to navigate, understand, and use our services
          effectively.
        </p>

        <h2 className="text-xl font-semibold">2. What We Have Done</h2>
        <p>We have implemented the following accessibility features:</p>

        <h3 className="text-lg font-medium">Responsive Design</h3>
        <p>
          Our platform uses responsive design principles with Tailwind CSS
          breakpoints (sm, md, lg, xl) to ensure content is readable and usable
          across all device sizes, from mobile phones to large desktop monitors.
        </p>

        <h3 className="text-lg font-medium">Mobile-First Navigation</h3>
        <p>
          iSpice uses a mobile-first approach with bottom navigation, making it
          easy to access key features with one hand on mobile devices.
        </p>

        <h3 className="text-lg font-medium">Keyboard Accessibility</h3>
        <p>
          Our forms and interactive elements are designed to be accessible via
          keyboard navigation. Users can complete registration, login, listing
          creation, and other forms using only a keyboard.
        </p>

        <h3 className="text-lg font-medium">Focus Indicators</h3>
        <p>
          Interactive elements include visible focus indicators so keyboard
          users can clearly see which element is currently selected.
        </p>

        <h3 className="text-lg font-medium">Readable Typography</h3>
        <p>
          We use the Inter font for body text and Fraunces for headings,
          providing clear, legible typography at various sizes. Text is scalable
          and adaptable to user preferences.
        </p>

        <h3 className="text-lg font-medium">Color Contrast</h3>
        <p>
          Our color system is built using CSS custom properties that define
          foreground and background colors for consistent contrast across light
          and dark modes.
        </p>

        <h3 className="text-lg font-medium">Reduced Motion Support</h3>
        <p>
          We respect the{" "}
          <code>prefers-reduced-motion</code> media query. Users who have
          enabled reduced motion settings in their operating system will see
          simplified animations and transitions.
        </p>

        <h3 className="text-lg font-medium">Text Alternatives</h3>
        <p>
          Icons and interactive elements include appropriate aria-labels and text
          alternatives so that screen readers and assistive technologies can
          convey their purpose.
        </p>

        <h2 className="text-xl font-semibold">
          3. WCAG Compliance Disclaimer
        </h2>
        <p>
          While we have made significant efforts to improve accessibility, we
          have not yet conducted a formal audit against the Web Content
          Accessibility Guidelines (WCAG) 2.1 or 2.2 standards. We do not
          currently claim full WCAG compliance.
        </p>
        <p>
          We are continuously working to improve the accessibility of our
          platform and welcome feedback from our users.
        </p>

        <h2 className="text-xl font-semibold">4. Known Limitations</h2>
        <p>
          Some areas of our platform may not yet be fully accessible. These
          include We strive to meet WCAG 2.1 AA standards but some legacy features may not fully comply. We are actively working to address
          these areas.
        </p>

        <h2 className="text-xl font-semibold">5. Feedback & Contact</h2>
        <p>
          We want to hear from you. If you encounter any accessibility barriers
          on iSpice, or if you have suggestions for improvement, please contact
          us at:
        </p>
        <p className="rounded-lg bg-muted p-4 font-medium">
          📧 accessibility@spicyin.com
        </p>
        <p>
          We will do our best to address your feedback promptly and make
          improvements where possible.
        </p>

        <h2 className="text-xl font-semibold">6. Future Plans</h2>
        <p>
          We plan to conduct a comprehensive accessibility audit and work toward
          WCAG 2.2 AA compliance in the future. Our roadmap includes:
        </p>
        <ul className="list-disc space-y-2 pl-6">
          <li>Formal WCAG 2.2 audit by qualified assessors</li>
          <li>Improved screen reader support across all features</li>
          <li>Enhanced keyboard navigation workflows</li>
          <li>Additional language support and localization</li>
          <li>Regular accessibility testing with assistive technologies</li>
        </ul>
      </section>
    </main>
  );
}
