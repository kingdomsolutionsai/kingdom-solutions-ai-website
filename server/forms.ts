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
  formatContactEmail,
  formatAssessmentEmail,
  formatAssessmentResultsEmail,
  formatVictorsCircleOwnerEmail,
  formatVictorsCircleApplicantEmail,
} from "./brevo";
import { buildCapacityLeakAuditNotes, fileLeadWithConstance } from "./constance";
import { generateCapacityLeakAudit } from "./llm";
import { calculateAssessment, assessmentResultLabel } from "../shared/entrepreneurAssessment";

import { EVERGREEN_LIST, listForAssessment, requestMarketingConsent } from "./marketingDoi";

const OWNER = { email: "tabitha@kingdomsolutionsai.com", name: "Tabitha Rector" };

// Public URL of the hosted Handbook PDF (dropped into client/public/assets/).
const HANDBOOK_URL = "https://kingdomsolutionsai.com/assets/handbook.pdf";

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

      // 3. File the lead into the Notion Pipeline via Constance, reusing the
      //    same webhook the Lead Generator & Qualifier already writes to.
      //    Best-effort: a failure here never blocks the visitor's emails.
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
  // Handbook download request — free lead magnet for the emerging-entrepreneur
  // lane. Follows the same pattern as the other forms: notify Tabitha, email
  // the visitor their download link, and file the lead into the Notion Pipeline
  // via Constance as source "Handbook" so this audience is segmented in the
  // pipeline. Reuses existing email helpers with inline HTML (no brevo.ts
  // change required) — refine the templates later if desired.
  // ---------------------------------------------------------------------------
  submitHandbookRequest: publicProcedure
    .input(
      z.object({
        firstName: z.string().trim().min(1).max(100),
        email: z.string().trim().email().max(254),
        marketingConsent: z.boolean().default(false),
        source: z.enum(["handbook", "homepage"]).default("handbook"),
      })
    )
    .mutation(async ({ input }) => {
      // 1. Notify Tabitha of the new handbook lead.
      const notified = await sendBrevoEmail({
        to: OWNER,
        subject: "New Handbook Download | Kingdom Solutions Business & AI™",
        htmlContent: `
          <div style="font-family: Georgia, serif; color: #10100f; line-height: 1.6;">
            <h2 style="color: #8c6927;">New Handbook Download</h2>
            <p><strong>Name:</strong> ${escapeHtml(input.firstName)}</p>
            <p><strong>Email:</strong> ${escapeHtml(input.email)}</p>
            <p>Filed to the pipeline as source "Handbook".</p>
          </div>
        `,
        replyToEmail: input.email,
        replyToName: input.firstName,
      });

      // 2. Send the visitor their download link.
      const participantNotified = await sendBrevoEmail({
        to: { email: input.email, name: input.firstName },
        subject: "Your Right-Order Business Starter Handbook is ready",
        htmlContent: `
          <div style="font-family: Georgia, serif; color: #10100f; line-height: 1.7; max-width: 560px; margin: 0 auto;">
            <p style="font-size: 18px;">Hi ${escapeHtml(input.firstName)},</p>
            <p>Thank you for requesting <em>The Right-Order Business Starter Handbook™</em>. Here is your copy:</p>
            <p style="text-align: center; margin: 32px 0;">
              <a href="${HANDBOOK_URL}"
                 style="display: inline-block; background: #cda34b; color: #10100f; font-family: Arial, sans-serif; font-size: 13px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; text-decoration: none; padding: 15px 28px; border-radius: 6px;">
                Download the Right-Order Handbook
              </a>
            </p>
            <p>This handbook walks you through moving from expertise and vision to a clear, compliant, revenue-ready business, in the right order, without the overwhelm.</p>
            <p style="margin-top: 28px;">When you are ready for what comes next, you can find your current stage and your next right step through our resources at
              <a href="https://kingdomsolutionsai.com" style="color: #8c6927;">kingdomsolutionsai.com</a>.
            </p>
            <p style="margin-top: 28px; color: #6e685f; font-family: Arial, sans-serif; font-size: 13px;">
              Kingdom Solutions Business & AI™<br/>
              Clarity · Alignment · Leverage · Legacy
            </p>
          </div>
        `,
      });

      // 3. File the lead into the Notion Pipeline via Constance. Best-effort:
      //    a failure here never blocks the visitor's download.
      const filedWithConstance = await fileLeadWithConstance({
        name: input.firstName,
        email: input.email,
        source: "Handbook",
        stage: "New Lead",
        notes: `Requested the free Right-Order Business Starter Handbook via ${input.source}. Optional marketing confirmation requested: ${input.marketingConsent ? "Yes" : "No"}. Not evidence of confirmed consent.`,
      });

      const marketingStatus = await requestMarketingConsent({ ...input, listId: EVERGREEN_LIST });
      return { success: true, notified, participantNotified, filedWithConstance, marketingStatus };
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
