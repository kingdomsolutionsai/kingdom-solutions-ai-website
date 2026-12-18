/**
 * Website lead filing through the existing private portal / Notion Pipeline.
 * The legacy module and function name remain for compatibility with current
 * forms and tests; they no longer send anything to Constance.
 *
 * Set WEBSITE_LEAD_SECRET on both approved Render services and
 * WEBSITE_LEAD_ENABLED=true on the portal before deploying the website.
 * No marketing-list writes, owner credentials or customer response changes.
 */
import { isRenderPreview } from "./previewSafety";
import { sendBrevoEmail, escapeHtml } from "./brevo";

const PIPELINE_LEAD_URL = "https://ksai-portal.onrender.com/api/website-lead";
const OWNER = { email: "tabitha@kingdomsolutionsai.com", name: "Tabitha Rector" };

interface LeadPayload {
  name: string;
  email?: string;
  source: string;
  notes?: string;
  stage?: string;
}

async function flagFilingFailure(payload: LeadPayload, reason: string): Promise<boolean> {
  console.error("[Pipeline] Lead filing not verified:", reason);
  try {
    const notified = await sendBrevoEmail({
      to: OWNER,
      subject: "Action needed: Website lead not filed in Pipeline",
      htmlContent: "<p>A website request could not be verified in the Pipeline. Review the original form notification and the existing contact before retrying.</p>"
        + "<p><strong>Source:</strong> " + escapeHtml(payload.source)
        + "<br><strong>Name:</strong> " + escapeHtml(payload.name)
        + "<br><strong>Email:</strong> " + escapeHtml(payload.email || "(none)")
        + "<br><strong>Reason:</strong> " + escapeHtml(reason) + "</p>"
        + "<p>This is an internal operational notice, not evidence of marketing consent.</p>",
    });
    if (!notified) console.error("[Pipeline] Owner exception notification could not be sent.");
  } catch {
    console.error("[Pipeline] Owner exception notification unavailable.");
  }
  return false;
}

export async function fileLeadToPipeline(payload: LeadPayload): Promise<boolean> {
  // Preview/test submissions never write to the production Pipeline or email the owner.
  if (isRenderPreview()) return false;
  const secret = process.env.WEBSITE_LEAD_SECRET;
  if (!secret || secret.length < 32) {
    return flagFilingFailure(payload, "Website intake authentication is not configured.");
  }
  try {
    const response = await fetch(PIPELINE_LEAD_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-website-lead-secret": secret,
      },
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) return flagFilingFailure(payload, "Pipeline HTTP " + response.status);
    const data = (await response.json()) as { ok?: boolean; created?: boolean; duplicate?: boolean };
    if (data.ok !== true || typeof data.created !== "boolean" || typeof data.duplicate !== "boolean")
      return flagFilingFailure(payload, "Pipeline response was incomplete.");
    console.info("[Pipeline] Lead filing verified; created:", data.created, "duplicate submission:", data.duplicate);
    return true;
  } catch {
    // A lost response can mean the portal already filed the lead. The portal
    // deduplicates repeat requests; the owner is asked to reconcile first.
    return flagFilingFailure(payload, "Pipeline request or response unavailable.");
  }
}

// Backward-compatible name: no actual Constance request remains.
export const fileLeadWithConstance = fileLeadToPipeline;

/**
 * Build the Notes field for a Capacity Leak Audit submission. Role and
 * Company/Ministry Name have no dedicated Pipeline columns, so per
 * decision they're folded into Notes as readable text.
 */
export function buildCapacityLeakAuditNotes(data: {
  role?: string;
  company?: string;
  challenge?: string;
  calendarText?: string;
}): string {
  const parts: string[] = [];
  if (data.role) parts.push(`Role: ${data.role}`);
  if (data.company) parts.push(`Company/Ministry: ${data.company}`);
  if (data.challenge) parts.push(`Biggest challenge: ${data.challenge}`);
  if (data.calendarText) parts.push("Provided a representative week (see submission email for full text)");
  return parts.join(" | ");
}
