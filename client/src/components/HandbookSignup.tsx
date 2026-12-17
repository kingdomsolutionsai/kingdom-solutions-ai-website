import { useState } from "react";
import { trpc } from "@/lib/trpc";

const fieldClass = "w-full px-4 py-3 bg-cream border border-taupe rounded-sm font-body text-sm text-charcoal focus:border-gold focus:ring-1 focus:ring-gold/30 outline-none";

export default function HandbookSignup({ source }: { source: "handbook" | "homepage" }) {
  const [form, setForm] = useState({ firstName: "", email: "" });
  const mutation = trpc.forms.submitHandbookRequest.useMutation();
  const delivery = mutation.isError ? "failed" : mutation.data?.delivery;

  if (delivery === "confirm") return (
    <div className="text-center bg-card border border-taupe rounded-sm p-8 lg:p-10" role="status">
      <h3 className="font-display text-2xl font-medium text-charcoal mb-3">Check your email.</h3>
      <p className="font-body text-base text-charcoal-light">
        Your Handbook is waiting. Click the button in the email from Tabitha Rector to confirm and download it. If you don't see it in a few minutes, check Promotions or Spam.
      </p>
    </div>
  );

  if (delivery === "direct") return (
    <div className="text-center bg-card border border-taupe rounded-sm p-8 lg:p-10" role="status">
      <h3 className="font-display text-2xl font-medium text-charcoal mb-3">Your Handbook is on its way.</h3>
      <p className="font-body text-base text-charcoal-light">
        We've emailed your copy. If you don't see it in a few minutes, check Promotions or Spam.
      </p>
    </div>
  );

  if (delivery === "failed") return (
    <div className="text-center bg-card border border-taupe rounded-sm p-8 lg:p-10" role="alert">
      <h3 className="font-display text-2xl font-medium text-charcoal mb-3">We couldn't send your Handbook just now.</h3>
      <p className="font-body text-base text-charcoal-light mb-5">
        Tabitha has been notified and will send your copy personally. You can also email{" "}
        <a href="mailto:tabitha@kingdomsolutionsai.com" className="underline underline-offset-4">tabitha@kingdomsolutionsai.com</a>.
      </p>
      <button type="button" className="btn-gold rounded-sm" onClick={() => mutation.reset()}>Try again</button>
    </div>
  );

  return (
    <div>
      <div className="text-center mb-8">
        <h2 className="font-display text-3xl font-medium text-charcoal mb-3">Get the free Right-Order Business Starter Handbook™</h2>
        <p className="font-body text-base text-charcoal-light">
          Enter your name and email. I'll send your Handbook along with practical business-building emails, resources and occasional offers. You can unsubscribe anytime.
        </p>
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
        <button type="submit" disabled={mutation.isPending} className="w-full btn-gold rounded-sm disabled:opacity-60">
          {mutation.isPending ? "Sending…" : "Send my Handbook"}
        </button>
        <p className="font-body text-xs text-charcoal-light text-center leading-relaxed">
          You'll get a confirmation email first. Click it to get your Handbook. <a href="/privacy" className="underline underline-offset-4">Privacy Policy</a>
        </p>
      </form>
    </div>
  );
}
