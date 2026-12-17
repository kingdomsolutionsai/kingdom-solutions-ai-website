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
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey || process.env.MARKETING_DOI_ENABLED !== "true") return "unavailable";
  if (![33, 34, 35, 36, 37, EVERGREEN_LIST].includes(input.listId)) return "unavailable";
  const email = input.email.trim().toLowerCase();
  if (!permitsPreviewEmail(email)) return "unavailable";
  // The live evergreen series must not receive preview traffic.
  if (isRenderPreview() && input.listId === EVERGREEN_LIST) return "unavailable";
  const origin = siteOrigin();
  if (!origin) return "unavailable";
  const now = Date.now();
  // In-process duplicate guard. Not a replacement for edge rate limiting.
  if ((pending.get(email) || 0) > now) return "check_inbox";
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
      if (data.emailBlacklisted || data.listIds.some((id) => EXCLUDED_LISTS.has(id))) return "check_inbox";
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
        templateId: DOI_TEMPLATE,
        redirectionUrl: `${origin}/subscribe-confirmed`,
        ...(attributes ? { attributes } : {}),
      }),
    });
    if (!response.ok) {
      console.warn("[Marketing DOI] Brevo confirmation request failed:", response.status);
      pending.delete(email);
      return "unavailable";
    }
    return "check_inbox";
  } catch {
    pending.delete(email);
    console.warn("[Marketing DOI] Confirmation request unavailable.");
    return "unavailable";
  }
}
