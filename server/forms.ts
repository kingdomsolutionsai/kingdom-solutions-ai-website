import { z } from "zod";
import { publicProcedure, router } from "./_core/trpc";
import {
  sendBrevoEmail,
  escapeHtml,
  formatCapacityLeakAuditEmail,
  formatCapacityLeakAuditParticipantEmail,
  formatCapacityLeakAuditResultsEmail,
  formatClarityProIntakeEmail,
  formatClarityProParticipantEmail,
  formatClarityProWaitlistOwnerEmail,
  formatClarityProWaitlistParticipantEmail,
  formatContactEmail,
  formatAssessmentEmail,
  formatAssessmentResultsEmail,
  formatVictorsCircleOwnerEmail,
  formatVictorsCircleApplicantEmail,
} from "./brevo";
import { buildCapacityLeakAuditNotes, fileLeadWithConstance } from "./constance";
import { generateCapacityLeakAudit } from "./llm";
import { calculateAssessment, assessmentResultLabel } from "../shared/entrepreneurAssessment";

import { EVERGREEN_LIST, listForAssessment, requestDoi, requestMarketingConsent } from "./marketingDoi";
import { HANDBOOK_DOWNLOAD_PAGE, HANDBOOK_PDF_PATH, type HandbookDelivery } from "../shared/handbook";
import { isRenderPreview, siteOrigin } from "./previewSafety";

// Dedicated release notifications only. Never enroll in the evergreen sequence.
async function saveClaritySignup(email: string) {
  const key = process.env.BREVO_API_KEY;
  const list = 46;
  if (isRenderPreview() || !key) {
    throw new Error("Waitlist unavailable");
  }
  const destination = await fetch("https://api.brevo.com/v3/contacts/lists/" + list, {
    headers: { "api-key": key },
    signal: AbortSignal.timeout(5000)
  });
  if (!destination.ok) throw new Error("Waitlist lookup failed");
  const target = await destination.json();
  if (target.id !== list || target.name !== "Kingdom Solutions: Clarity Pro Waitlist (release only)") {
    throw new Error("Waitlist mismatch");
  }
  const response = await fetch("https://api.brevo.com/v3/contacts", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({ email, listIds: [list], updateEnabled: true }),
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error("Waitlist storage failed");
}

// Backup delivery email, used only when no confirmation email is sent.
export function formatHandbookEmail(firstName: string): string {
  const origin = siteOrigin() ?? "https://www.kingdomsolutionsai.com";
  return `
    <div style="font-family: Georgia, serif; color: #10100f; line-height: 1.7; max-width: 560px; margin: 0 auto;">
      <p style="font-size: 18px;">Hi ${escapeHtml(firstName)},</p>
      <p>Thank you for requesting <em>The Right-Order Business Starter Handbook™</em>. Here is your copy:</p>
      <p style="text-align: center; margin: 32px 0;">
        <a href="${origin}${HANDBOOK_PDF_PATH}"
           style="display: inline-block; background: #cda34b; color: #10100f; font-family: Arial, sans-serif; font-size: 13px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; text-decoration: none; padding: 15px 28px; border-radius: 6px;">
          Download the Right-Order Handbook
        </a>
      </p>
      <p>This handbook walks you through moving from expertise and vision to a clear, compliant, revenue-ready business, in the right order, without the overwhelm.</p>
      <p style="margin-top: 28px;">When you are ready for what comes next, you can find your current stage and your next right step through our resources at
        <a href="https://www.kingdomsolutionsai.com" style="color: #8c6927;">kingdomsolutionsai.com</a>.
      </p>
      <p style="margin-top: 28px; color: #6e685f; font-family: Arial, sans-serif; font-size: 13px;">
        Kingdom Solutions Business & AI™<br/>
        Clarity · Alignment · Leverage · Legacy
      </p>
    </div>
  `;
}

const OWNER = { email: "tabitha@kingdomsolutionsai.com", name: "Tabitha Rector" };



export const formsRouter = router({
  submitCapacityLeakAudit: publicProcedure
    .input(
      z.object({
        firstName: z.string().min(1),
        lastName: z.string().min(1),
        email: z.string().trim().email().max(254),
        marketingConsent: z.boolean().default(false),
        role: z.string().optional(),
        company: z.string().optional(),
        challenge: z.string().optional(),
        calendarText: z.string().max(8000).optional(),
      })
    )
    .mutation(async ({ input }) => {
      // 1. Notify Tabitha (existing behavior)
      const notified = await sendBrevoEmail({
        to: OWNER,
        subject: "New Capacity Leak Audit Submission",
        htmlContent: formatCapacityLeakAuditEmail(input),
        replyToEmail: input.email,
        replyToName: `${input.firstName} ${input.lastName}`,
      });

      // 2. Generate and send the real, personalized audit to the participant.
      //    Falls back to the "24 hours" placeholder only if AI generation
      //    isn't configured yet (LLM_API_KEY / LLM_MODEL not set in Render) —
      //    the form keeps working either way, it just upgrades once the key
      //    is added.
      let participantNotified: boolean;
      let auditGenerated: boolean;
      try {
        const auditText = await generateCapacityLeakAudit(input);
        participantNotified = await sendBrevoEmail({
          to: { email: input.email, name: `${input.firstName} ${input.lastName}` },
          subject: `${input.firstName}, your Capacity Leak Audit™ results`,
          htmlContent: formatCapacityLeakAuditResultsEmail({ firstName: input.firstName, auditText }),
        });
        auditGenerated = true;
      } catch (error) {
        console.warn("[CapacityLeakAudit] Falling back to placeholder email:", error instanceof Error ? error.message : error);
        participantNotified = await sendBrevoEmail({
          to: { email: input.email, name: `${input.firstName} ${input.lastName}` },
          subject: "Your Capacity Leak Audit™ is on its way",
          htmlContent: formatCapacityLeakAuditParticipantEmail(input),
        });
        auditGenerated = false;
      }

      // 3. File the lead into the existing Notion Pipeline via the lead portal.
      //    Failure triggers an internal owner exception alert, not a marketing enrollment.
      //    The legacy response field remains for compatibility.
      const filedWithConstance = await fileLeadWithConstance({
        name: `${input.firstName} ${input.lastName}`,
        email: input.email,
        source: "Capacity Leak Audit",
        stage: "New Lead",
        notes: `${buildCapacityLeakAuditNotes(input)}. Optional marketing confirmation requested: ${input.marketingConsent ? "Yes" : "No"}. Not evidence of confirmed consent.`,
      });

      const marketingStatus = await requestMarketingConsent({ ...input, listId: EVERGREEN_LIST });
      return { success: true, notified, participantNotified, filedWithConstance, auditGenerated, marketingStatus };
    }),

  submitClarityProIntake: publicProcedure
    .input(
      z.object({
        firstName: z.string().min(1),
        email: z.string().email(),
        clarityNeed: z.string().optional(),
        background: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const notified = await sendBrevoEmail({
        to: OWNER,
        subject: "New Clarity Pro™ Intake Submission",
        htmlContent: formatClarityProIntakeEmail(input),
        replyToEmail: input.email,
        replyToName: input.firstName,
      });

      const participantNotified = await sendBrevoEmail({
        to: { email: input.email, name: input.firstName },
        subject: "Your clarity journey begins",
        htmlContent: formatClarityProParticipantEmail(input),
      });

      return { success: true, notified, participantNotified };
    }),

  // Clarity Pro waitlist while customer accounts and checkout are being built.
  // Notifies Tabitha and confirms to the person. Does not add anyone to a
  // marketing list.
  submitClarityProWaitlist: publicProcedure
    .input(
      z.object({
        firstName: z.string().trim().min(1).max(100),
        releaseConsent: z.literal(true),
        email: z.string().trim().email().max(254),
      })
    )
    .mutation(async ({ input }) => {
      await saveClaritySignup(input.email.trim().toLowerCase());
      const notified = await sendBrevoEmail({
        to: OWNER,
        subject: "New Clarity Pro™ Waitlist Signup",
        htmlContent: formatClarityProWaitlistOwnerEmail(input),
        replyToEmail: input.email,
        replyToName: input.firstName,
      }).catch(() => false);
      const participantNotified = await sendBrevoEmail({
        to: { email: input.email, name: input.firstName },
        subject: "You're on the Clarity Pro™ waitlist",
        htmlContent: formatClarityProWaitlistParticipantEmail(input),
      }).catch(() => false);
      if (!notified) console.warn("Clarity waitlist saved but owner notification failed");
      return { success: true, participantNotified };
    }),

  submitContact: publicProcedure
    .input(
      z.object({
        firstName: z.string().min(1),
        lastName: z.string().min(1),
        email: z.string().email(),
        subject: z.string().min(1),
        message: z.string().min(1),
      })
    )
    .mutation(async ({ input }) => {
      const notified = await sendBrevoEmail({
        to: OWNER,
        subject: "New Kingdom Solutions AI™ Contact Form Submission",
        htmlContent: formatContactEmail(input),
        replyToEmail: input.email,
        replyToName: `${input.firstName} ${input.lastName}`,
      });

      return { success: true, notified };
    }),

  // ---------------------------------------------------------------------------
  // Handbook request. The Handbook is delivered through a Handbook-specific
  // confirmation email: clicking it confirms her subscription to the evergreen
  // list and opens the download page. The form states this trade plainly.
  // Backups so no one is left without it:
  // - already subscribed, a client, or unsubscribed earlier: email the
  //   Handbook directly (never re-subscribe someone who unsubscribed);
  // - confirmation request fails: email the Handbook directly and alert Tabitha.
  // ---------------------------------------------------------------------------
  submitHandbookRequest: publicProcedure
    .input(
      z.object({
        firstName: z.string().trim().min(1).max(100),
        email: z.string().trim().email().max(254),
        source: z.enum(["handbook", "homepage"]).default("handbook"),
      })
    )
    .mutation(async ({ input }) => {
      const outcome = await requestDoi(
        { email: input.email, firstName: input.firstName, listId: EVERGREEN_LIST },
        { templateId: Number(process.env.HANDBOOK_DOI_TEMPLATE_ID || 0), redirectPath: HANDBOOK_DOWNLOAD_PAGE },
      );

      let delivery: HandbookDelivery = "confirm";
      let participantNotified = false;
      if (outcome !== "sent" && outcome !== "pending") {
        participantNotified = await sendBrevoEmail({
          to: { email: input.email, name: input.firstName },
          subject: "Your Right-Order Business Starter Handbook is ready",
          htmlContent: formatHandbookEmail(input.firstName),
        });
        delivery = participantNotified ? "direct" : "failed";
      }

      const howDelivered = {
        sent: "Handbook confirmation email sent. She joins the evergreen list only after she clicks it.",
        pending: "She asked again within 15 minutes. Her earlier confirmation email still applies.",
        already_subscribed: "Already on a business list or a client. Handbook emailed directly, no confirmation needed.",
        not_eligible: "She unsubscribed earlier. Handbook emailed directly. She was not re-subscribed.",
        unsupported_address: "Her address contains a \"+\", which Brevo's confirmation link cannot handle. Handbook emailed directly. She is not on your list.",
        unavailable: "The confirmation email could not be requested, so the Handbook was emailed directly. She is NOT on your list. Consider a personal follow-up.",
      }[outcome];
      const actionNeeded = outcome === "unavailable" || delivery === "failed";

      // Notify Tabitha. Problems are flagged in the subject so they are never silent.
      const notified = await sendBrevoEmail({
        to: OWNER,
        subject: delivery === "failed"
          ? `Action needed: Handbook not delivered | ${input.firstName}`
          : actionNeeded
            ? `Action needed: Handbook sent without confirmation | ${input.firstName}`
            : "New Handbook Download | Kingdom Solutions Business & AI™",
        htmlContent: `
          <div style="font-family: Georgia, serif; color: #10100f; line-height: 1.6;">
            <h2 style="color: #8c6927;">${actionNeeded ? "Action needed: Handbook request" : "New Handbook Download"}</h2>
            <p><strong>Name:</strong> ${escapeHtml(input.firstName)}</p>
            <p><strong>Email:</strong> ${escapeHtml(input.email)}</p>
            <p><strong>Delivery:</strong> ${escapeHtml(howDelivered)}</p>
            ${delivery === "failed" ? "<p><strong>The Handbook email was not accepted for delivery. Please send it to her by hand.</strong></p>" : ""}
            <p>Filed to the pipeline as source "Handbook".</p>
          </div>
        `,
        replyToEmail: input.email,
        replyToName: input.firstName,
      });

      // File the lead into the existing Notion Pipeline via the lead portal.
      // Failure alerts the owner and never blocks Handbook delivery.
      const filedWithConstance = await fileLeadWithConstance({
        name: input.firstName,
        email: input.email,
        source: "Handbook",
        stage: "New Lead",
        notes: `Requested the free Right-Order Business Starter Handbook via ${input.source}. ${howDelivered} Not evidence of confirmed consent.`,
      });

      return { success: true, delivery, notified, participantNotified, filedWithConstance };
    }),
  submitVictorsCircleApplication: publicProcedure
    .input(
      z.object({
        firstName: z.string().min(1),
        lastName: z.string().min(1),
        email: z.string().email(),
        phone: z.string().optional(),
        currentRole: z.string().min(1),
        motivation: z.string().min(1),
        commitmentConfirmed: z.literal(true),
      })
    )
    .mutation(async ({ input }) => {
      const notified = await sendBrevoEmail({
        to: OWNER,
        subject: `New Victor's Circle Application — ${input.firstName} ${input.lastName}`,
        htmlContent: formatVictorsCircleOwnerEmail(input),
        replyToEmail: input.email,
        replyToName: input.firstName,
      });
      const applicantNotified = await sendBrevoEmail({
        to: { email: input.email, name: input.firstName },
        subject: "Your Victor's Circle Application",
        htmlContent: formatVictorsCircleApplicantEmail(input),
      });
      const filedWithConstance = await fileLeadWithConstance({
        name: `${input.firstName} ${input.lastName}`,
        email: input.email,
        source: "Victor's Circle Application",
        stage: "New Lead",
        notes: `Role: ${input.currentRole}. Motivation: ${input.motivation}`,
      });
      return { success: true, notified, applicantNotified, filedWithConstance };
    }),
  
  // ---------------------------------------------------------------------------
  // Calculate the Four Gaps result from validated answers on the server.
  // The browser shows the same shared result without waiting for email.
  // Result delivery is independent of the optional double-opt-in request.
  // ---------------------------------------------------------------------------
  submitAssessmentRequest: publicProcedure
    .input(
      z
        .object({
          firstName: z.string().trim().min(1).max(100),
          email: z.string().trim().email().max(254),
          marketingConsent: z.boolean().default(false),
          answers: z
            .record(z.string(), z.number().int().min(0).max(3))
            .refine((answers) => {
              try {
                calculateAssessment(answers);
                return true;
              } catch {
                return false;
              }
            }, "Please answer every assessment question with a valid option."),
        })
        .strict(),
    )
    .mutation(async ({ input }) => {
      const result = calculateAssessment(input.answers);
      const label = assessmentResultLabel(result);
      const [notified, participantNotified, filedWithConstance] =
        await Promise.all([
          sendBrevoEmail({
            to: OWNER,
            subject: `Entrepreneur Readiness Check | ${input.firstName} (${label})`,
            htmlContent: formatAssessmentEmail({ ...input, result }),
            replyToEmail: input.email,
            replyToName: input.firstName,
          }),
          sendBrevoEmail({
            to: { email: input.email, name: input.firstName },
            subject: `${input.firstName}, your next business priority: ${label}`,
            htmlContent: formatAssessmentResultsEmail({
              firstName: input.firstName,
              result,
            }),
          }),
          fileLeadWithConstance({
            name: input.firstName,
            email: input.email,
            source: "Entrepreneur Assessment",
            stage: "New Lead",
            notes: `Assessment version: Four Gaps v1. Priority: ${label}. Other areas: ${result.secondaryGaps.join(", ") || "None flagged"}. Structure focus: ${result.structureType || "Not primary"}. Recommended next step: ${result.recommendation.label}. Scores (out of 9): ${JSON.stringify(result.scores)}. Requested result email. Optional marketing confirmation requested: ${input.marketingConsent ? "Yes" : "No"}. Not evidence of confirmed consent.`,
          }),
        ]);
      // A missing result email must never be silent: alert the owner so she
      // can send the result by hand. (Preview guards still apply.)
      if (!participantNotified) {
        console.warn(`[Assessment] Result email not accepted for delivery (${label}).`);
        await sendBrevoEmail({
          to: OWNER,
          subject: `Action needed: result email not delivered | ${input.firstName} (${label})`,
          htmlContent: `<p>The Readiness Check result email to <strong>${escapeHtml(input.email)}</strong> was not accepted for delivery.</p><p>Result: <strong>${escapeHtml(label)}</strong>. Her result still showed on the page. Please send it by hand or reply to her.</p>`,
          replyToEmail: input.email,
          replyToName: input.firstName,
        });
      }
      const marketingStatus = await requestMarketingConsent({ ...input, listId: listForAssessment(result) });
      return {
        success: true,
        result,
        marketingStatus,
        notified,
        participantNotified,
        filedWithConstance,
      };
    }),
});
