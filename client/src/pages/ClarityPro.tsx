import { Link } from "wouter";
import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import "@/styles/constance-sales-page.css";

// Checkout paused until customer accounts and automated access are ready.

function ClarityProWaitlist() {
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [done, setDone] = useState<boolean | null>(null);
  const join = trpc.forms.submitClarityProWaitlist.useMutation({ onSuccess: result => setDone(result.participantNotified) });
  if (done !== null) {
    return (
      <p role="status" style={{ marginTop: "1rem" }}>
        You're on the waitlist. {done ? "Check your inbox for confirmation." : "We couldn't send your confirmation email. Your place is saved."}
      </p>
    );
  }
  return (
    <form
      id="waitlist"
      onSubmit={(e) => {
        e.preventDefault();
        join.mutate({ firstName, email, releaseConsent: true });
      }}
      style={{ display: "grid", gap: "0.6rem", marginTop: "1rem", maxWidth: "420px" }}
    >
      <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.85rem" }}>
        First name
        <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name"
          style={{ padding: "0.7rem 0.8rem", border: "1px solid #c9b48a", borderRadius: "6px", fontSize: "1rem", color: "#10100f", background: "#fff" }} />
      </label>
      <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.85rem" }}>
        Email
        <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email"
          style={{ padding: "0.7rem 0.8rem", border: "1px solid #c9b48a", borderRadius: "6px", fontSize: "1rem", color: "#10100f", background: "#fff" }} />
      </label>
      <label><input required type="checkbox" /> Email me a confirmation and let me know when Clarity Pro™ opens.</label>
      <button className="button button-dark" type="submit" disabled={join.isPending}>
        {join.isPending ? "Joining..." : "Join the Clarity Pro™ waitlist"}
      </button>
      {join.isError && <p role="alert" style={{ fontSize: "0.85rem" }}>Something went wrong. Please try again or use the contact page.</p>}
      <small style={{ fontSize: "0.75rem", opacity: 0.75 }}>We'll email you when Clarity Pro™ opens. No payment is taken now.</small>
    </form>
  );
}

export default function ClarityPro() {
  useEffect(() => {
    const prior = document.title;
    document.title = "Clarity Pro™ | Kingdom Solutions Business & AI™";
    return () => { document.title = prior; };
  }, []);
  return (
    <div className="constance-page">
      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow">Clarity Pro™ · Strategic AI planning partner</p>
          <h1>You have the expertise. <em>What comes next?</em></h1>
          <p style={{lineHeight:1.6}}>We’re building Clarity Pro™ to help experienced women decide who to serve, shape an offer and choose a practical next step that fits their week.</p>
          <p style={{marginTop:16}}>You bring your experience and judgment. You decide what moves forward.</p>
        </div>
        <div id="pricing" style={{background:"#e1bd72",color:"#181711",padding:"clamp(20px,4vw,48px)",minWidth:0,borderRadius:12}}>
          <h2 style={{color:"inherit"}}>Join the waitlist</h2>
          <p>Get an email when access opens. No payment or general newsletter signup is required.</p>
          <ClarityProWaitlist />
        </div>
      </section>
      <section className="section-shell" id="apply" style={{paddingBlock:48}}>
        <h2>Want to build your business alongside Tabitha?</h2>
        <p>Get personal guidance and accountability as you work through your offer, message and next steps.</p>
        <Link className="button button-dark" href="/business-fast-track">Explore the 30-Day Business Fast Track™</Link>
      </section>
    </div>
  );
}
