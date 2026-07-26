"use client";
import { useTranslations } from "next-intl";
import { useState, FormEvent, useRef } from "react";
import { Send, CheckCircle } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";

export default function ContactPage() {
  const t = useTranslations("contact");
  const formRef = useRef<HTMLFormElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError("");
    try {
      const form = new FormData(e.target as HTMLFormElement);
      const body = { name: `${form.get("firstName")} ${form.get("lastName")}`, email: form.get("email"), message: form.get("message") };
      const res = await fetch("/api/contact/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error("Failed to send");
      setSubmitted(true);
      formRef.current?.reset();
      setTimeout(() => setSubmitted(false), 4000);
    } catch {
      setError("Failed to send message. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-16 sm:py-24">
      <ScrollReveal className="text-center mb-10">
        <div className="flex items-center justify-center gap-2 mb-3">
          <span className="w-2 h-2 rounded-full bg-primary" />
          <span className="text-xs font-semibold text-primary uppercase tracking-wider">Get in Touch</span>
        </div>
        <h1 className="text-4xl sm:text-5xl font-extrabold text-foreground tracking-tight mb-4">{t("title")}</h1>
        <p className="text-muted-foreground text-lg">{t("subtitle")}</p>
      </ScrollReveal>

      <ScrollReveal>
        <div className="bg-card rounded-2xl shadow-xl p-8 sm:p-10 border border-border">
          <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">
            {error && <div className="bg-destructive/10 border border-destructive/30 text-destructive px-4 py-3 rounded-xl text-sm font-semibold">{error}</div>}

            <div className="grid sm:grid-cols-2 gap-4" style={{ animationDelay: "100ms" }}>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider">First Name</label>
                <input type="text" name="firstName" required placeholder="John" className="w-full px-4 py-3 rounded-xl bg-muted/30 border border-border text-foreground placeholder:text-muted-foreground transition-all duration-200 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider">Last Name</label>
                <input type="text" name="lastName" required placeholder="Doe" className="w-full px-4 py-3 rounded-xl bg-muted/30 border border-border text-foreground placeholder:text-muted-foreground transition-all duration-200 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
              </div>
            </div>

            <div className="space-y-1.5" style={{ animationDelay: "200ms" }}>
              <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider">Email</label>
              <input type="email" name="email" required placeholder="john@example.com" className="w-full px-4 py-3 rounded-xl bg-muted/30 border border-border text-foreground placeholder:text-muted-foreground transition-all duration-200 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>

            <div className="space-y-1.5" style={{ animationDelay: "300ms" }}>
              <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider">Message</label>
              <textarea name="message" rows={5} required placeholder="How can we help you?" className="w-full px-4 py-3 rounded-xl bg-muted/30 border border-border text-foreground placeholder:text-muted-foreground resize-none transition-all duration-200 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </div>

            <div className="" style={{ animationDelay: "400ms" }}>
              <button
                type="submit"
                disabled={sending}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-primary text-primary-foreground font-bold rounded-xl hover:shadow-xl hover:shadow-primary/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sending ? (
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                ) : submitted ? (
                  <span className="inline-flex items-center gap-2"><CheckCircle className="w-5 h-5" /> Message Sent!</span>
                ) : (
                  <span className="inline-flex items-center gap-2"><Send className="w-4 h-4" /> {t("form.submit")}</span>
                )}
              </button>
            </div>
          </form>
        </div>
      </ScrollReveal>
    </div>
  );
}
