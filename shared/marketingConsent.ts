// One consent statement for all Kingdom Solutions business signup forms.
export const BUSINESS_EMAIL_CONSENT = "Yes, I would like practical business-building emails, resources and occasional offers from Kingdom Solutions Business & AI™. I can unsubscribe at any time.";

export type MarketingStatus = "not_requested" | "check_inbox" | "unavailable";

export function marketingStatusMessage(status: MarketingStatus | undefined): string | null {
  if (status === "check_inbox") return "If confirmation is needed, look for a separate email and click its confirmation link. No action is needed if you already receive our business emails.";
  if (status === "unavailable") return "We could not request email confirmation right now. Your free resource is still available. Please try the optional signup again later.";
  return null;
}
