import { useState } from "react";
import { Download } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { BUSINESS_EMAIL_CONSENT, marketingStatusMessage } from "@shared/marketingConsent";

const HANDBOOK_PDF = "/assets/handbook.pdf";
const fieldClass = "w-full px-4 py-3 bg-cream border border-taupe rounded-sm font-body text-sm text-charcoal focus:border-gold focus:ring-1 focus:ring-gold/30 outline-none";

export default function HandbookSignup({ source }: { source: "handbook" | "homepage" }) {
  const [form, setForm] = useState({ firstName: "", email: "", marketingConsent: false });
  const [submitted, setSubmitted] = useState(false);
  const mutation = trpc.forms.submitHandbookRequest.useMutation({
    onSuccess: () => setSubmitted(true),
    onError: () => setSubmitted(true),
  });

  if (submitted) return (
    <div className="text-center bg-card border border-taupe rounded-sm p-8 lg:p-10" role="status">
      <h3 className="font-display text-2xl font-medium text-charcoal mb-3">Your Right-Order Handbook is ready.</h3>
      <p className="font-body text-base text-charcoal-light mb-5">
        {mutation.data?.participantNotified ? "Your email copy was accepted for delivery. You can also download it now." : "We could not confirm email delivery, but you can download your copy now."}
      </p>
      {form.marketingConsent && <p className="font-body text-sm text-charcoal-light mb-6">{marketingStatusMessage(mutation.data?.marketingStatus ?? "unavailable")}</p>}
      <a href={HANDBOOK_PDF} target="_blank" rel="noopener noreferrer" className="btn-gold rounded-sm inline-flex items-center gap-2">
        <Download size={16} /> Download the Right-Order Handbook
      </a>
    </div>
  );

  return (
    <div>
      <div className="text-center mb-8">
        <h2 className="font-display text-3xl font-medium text-charcoal mb-3">Get the free Right-Order Business Starter Handbook™</h2>
        <p className="font-body text-base text-charcoal-light">Start with the right steps in the right order. Enter your name and email to get your copy.</p>
      </div>
      <form className="bg-card border border-taupe rounded-sm p-7 lg:p-9 space-y-5" onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate({ ...form, source });
      }}>
        <div>
          <label htmlFor={source + "-first-name"} className="font-body text-sm font-medium text-charcoal mb-2 block">First name</label>
          <input id={source + "-first-name"} autoComplete="given-name" type="text" required maxLength={100} value={form.firstName}
            onChange={(e) => setForm({ ...form, firstName: e.target.value })} className={fieldClass} placeholder="Your first name" />
        </div>
        <div>
          <label htmlFor={source + "-email"} className="font-body text-sm font-medium text-charcoal mb-2 block">Email</label>
          <input id={source + "-email"} autoComplete="email" type="email" required maxLength={254} value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })} className={fieldClass} placeholder="your@email.com" />
        </div>
        <label className="flex items-start gap-3 font-body text-sm text-charcoal-light leading-relaxed">
          <input type="checkbox" className="mt-1 shrink-0 accent-[#8c6927]" checked={form.marketingConsent}
            onChange={(e) => setForm({ ...form, marketingConsent: e.target.checked })} />
          <span>{BUSINESS_EMAIL_CONSENT} (Optional)</span>
        </label>
        <button type="submit" disabled={mutation.isPending} className="w-full btn-gold rounded-sm disabled:opacity-60">
          {mutation.isPending ? "Preparing your copy…" : "Get my free Handbook"}
        </button>
        <p className="font-body text-xs text-charcoal-light text-center leading-relaxed">
          Your Handbook is free whether or not you subscribe. Optional emails require separate confirmation. <a href="/privacy" className="underline underline-offset-4">Privacy Policy</a>
        </p>
      </form>
    </div>
  );
}
