import { Download } from "lucide-react";
import { HANDBOOK_PDF_PATH } from "@shared/handbook";

// Opened from the Handbook confirmation email after she confirms.
export default function HandbookDownload() {
  return (
    <section className="pt-36 pb-24 bg-cream">
      <div className="container max-w-2xl text-center">
        <h1 className="font-display text-4xl text-charcoal mb-5">You're confirmed. Here's your Handbook.</h1>
        <a href={HANDBOOK_PDF_PATH} target="_blank" rel="noopener noreferrer" className="btn-gold rounded-sm inline-flex items-center gap-2 mb-7">
          <Download size={16} /> Download the Right-Order Handbook
        </a>
        <p className="font-body text-charcoal-light">Watch your inbox over the next few days for your first business-building email.</p>
      </div>
    </section>
  );
}
