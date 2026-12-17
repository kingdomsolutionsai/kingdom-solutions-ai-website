import type { AssessmentResult } from "../shared/entrepreneurAssessment";
import type { MarketingStatus } from "../shared/marketingConsent";
import { isRenderPreview, permitsPreviewEmail, siteOrigin } from "./previewSafety";

const BASE = "https://api.brevo.com/v3";
const DOI_TEMPLATE = 312;
export const EVERGREEN_LIST = 43;
// Existing clients and opted-in business contacts must not start a second journey.
const EXCLUDED_LISTS = new Set([27, 33, 34, 35, 36, 37, 38, EVERGREEN_LIST, 44]);
const COOLDOWN_MS = 15 * 60 * 1000;
const pending = new Map<string, number>();

export function listForAssessment(result: Pick<AssessmentResult, "primaryGap" | "structureType">): number {
  switch (result.primaryGap) {
    case "Direction": return 33;
    case "Offer": return 34;
    case "Audience": return 35;
    case "Structure": return result.structureType === "operations" ? 37 : 36;
    default: return EVERGREEN_LIST;
  }
}

/**
 * Detailed outcome of a confirmation request.
 * - sent: Brevo accepted the request and will email the confirmation link.
 * - pending: a confirmation was requested for this address minutes ago.
 * - already_subscribed: she is already on a business list or is a client.
 * - not_eligible: she unsubscribed earlier; we never re-subscribe her.
 * - unsupported_address: Brevo's confirmation link breaks on addresses with
 *   a "+" (live test, Dec 17 2026), so no confirmation is requested.
 * - unavailable: switched off, misconfigured, or Brevo failed.
 */
export type DoiOutcome = "sent" | "pending" | "already_subscribed" | "not_eligible" | "unsupported_address" | "unavailable";

export function hasPlusAddress(email: string): boolean {
  return email.split("@")[0].includes("+");
}

export async function requestDoi(
  input: { email: string; firstName: string; listId: number },
  options: { templateId?: number; redirectPath?: string } = {},
): Promise<DoiOutcome> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey || process.env.MARKETING_DOI_ENABLED !== "true") return "unavailable";
  if (![33, 34, 35, 36, 37, EVERGREEN_LIST].includes(input.listId)) return "unavailable";
  const templateId = options.templateId ?? DOI_TEMPLATE;
  if (!Number.isInteger(templateId) || templateId <= 0) return "unavailable";
  const email = input.email.trim().toLowerCase();
  if (hasPlusAddress(email)) return "unsupported_address";
  if (!permitsPreviewEmail(email)) return "unavailable";
  // The live evergreen series must not receive preview traffic.
  if (isRenderPreview() && input.listId === EVERGREEN_LIST) return "unavailable";
  const origin = siteOrigin();
  if (!origin) return "unavailable";
  const now = Date.now();
  // In-process duplicate guard. Not a replacement for edge rate limiting.
  if ((pending.get(email) || 0) > now) return "pending";
  pending.forEach((until, key) => { if (until <= now) pending.delete(key); });
  if (pending.size >= 10000) return "unavailable";
  pending.set(email, now + COOLDOWN_MS);
  const headers = { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" };
  try {
    const contact = await fetch(`${BASE}/contacts/${encodeURIComponent(email)}`, {
      headers, signal: AbortSignal.timeout(8000),
    });
    let attributes: Record<string, string> | undefined;
    if (contact.ok) {
      const data = await contact.json() as { emailBlacklisted?: boolean; listIds?: number[]; attributes?: Record<string, unknown> };
      if (!Array.isArray(data.listIds) || typeof data.emailBlacklisted !== "boolean") throw new Error("Incomplete contact response");
      if (data.emailBlacklisted) { pending.delete(email); return "not_eligible"; }
      if (data.listIds.some((id) => EXCLUDED_LISTS.has(id))) { pending.delete(email); return "already_subscribed"; }
      if (!data.attributes?.FIRSTNAME) attributes = { FIRSTNAME: input.firstName };
    } else if (contact.status === 404) {
      attributes = { FIRSTNAME: input.firstName };
    } else {
      throw new Error("Contact lookup unavailable");
    }
    const response = await fetch(`${BASE}/contacts/doubleOptinConfirmation`, {
      method: "POST", headers, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        email,
        includeListIds: [input.listId],
        templateId,
        redirectionUrl: `${origin}${options.redirectPath ?? "/subscribe-confirmed"}`,
        ...(attributes ? { attributes } : {}),
      }),
    });
    if (!response.ok) {
      console.warn("[Marketing DOI] Brevo confirmation request failed:", response.status);
      pending.delete(email);
      return "unavailable";
    }
    return "sent";
  } catch {
    pending.delete(email);
    console.warn("[Marketing DOI] Confirmation request unavailable.");
    return "unavailable";
  }
}

/**
 * A resource request alone is not permission. Brevo sends the separate opt-in
 * email and adds the contact to the selected list only after confirmation.
 * The launch switch stays off until the template and workflow are verified.
 */
export async function requestMarketingConsent(input: {
  email: string;
  firstName: string;
  marketingConsent: boolean;
  listId: number;
}): Promise<MarketingStatus> {
  if (input.marketingConsent !== true) return "not_requested";
  const outcome = await requestDoi(input);
  return outcome === "unavailable" || outcome === "unsupported_address" ? "unavailable" : "check_inbox";
}
