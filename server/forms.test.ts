import { describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { fileLeadWithConstance } from "./constance";
import { sendBrevoEmail, formatCapacityLeakAuditEmail, formatClarityProIntakeEmail, formatContactEmail } from "./brevo";
import { generateCapacityLeakAudit } from "./llm";

// Mock the brevo module for unit tests
// Isolate lead filing from transactional email/consent assertions.
// The separate constance.test.ts suite exercises the real transport and owner exception alerts.
vi.mock("./constance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./constance")>();
  return { ...actual, fileLeadWithConstance: vi.fn().mockResolvedValue(false) };
});

vi.mock("./brevo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./brevo")>();
  return {
    ...actual,
    sendBrevoEmail: vi.fn().mockResolvedValue(true),
  };
});

// Defaults to rejecting, matching real behavior with no LLM_API_KEY set.
// Individual tests can override with mockResolvedValueOnce for the
// AI-generated success path.
vi.mock("./llm", () => ({
  generateCapacityLeakAudit: vi.fn().mockRejectedValue(new Error("AI audit generation is not configured yet.")),
}));

function createPublicContext(): TrpcContext {
  return {
    user: null,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: () => {},
    } as unknown as TrpcContext["res"],
  };
}

describe("forms.submitCapacityLeakAudit", () => {
  it("accepts valid submission and returns success", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);

    const result = await caller.forms.submitCapacityLeakAudit({
      firstName: "Jane",
      lastName: "Doe",
      email: "jane@example.com",
      role: "CEO",
      company: "Acme Inc",
      challenge: "Too many meetings",
    });

    // No LLM_API_KEY in the test environment, so this exercises the
    // graceful-fallback path (placeholder email, not an AI-generated one).
    expect(result).toEqual({
      success: true,
      notified: true,
      participantNotified: true,
      filedWithConstance: false,
      auditGenerated: false,
      marketingStatus: "not_requested",
    });
  });

  it("sends the AI-generated results email and reports auditGenerated: true when LLM is configured", async () => {
    vi.mocked(generateCapacityLeakAudit).mockResolvedValueOnce(
      "You're likely leaking capacity through follow-up gaps.\n\nConsider a lightweight CRM habit."
    );

    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);

    const result = await caller.forms.submitCapacityLeakAudit({
      firstName: "Jane",
      lastName: "Doe",
      email: "jane@example.com",
      role: "CEO",
      company: "Acme Inc",
      challenge: "Too many meetings",
    });

    expect(result).toEqual({
      success: true,
      notified: true,
      participantNotified: true,
      filedWithConstance: false,
      auditGenerated: true,
      marketingStatus: "not_requested",
    });
  });

  it("rejects invalid email", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);

    await expect(
      caller.forms.submitCapacityLeakAudit({
        firstName: "Jane",
        lastName: "Doe",
        email: "not-an-email",
      })
    ).rejects.toThrow();
  });

  it("rejects missing required fields", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);

    await expect(
      caller.forms.submitCapacityLeakAudit({
        firstName: "",
        lastName: "Doe",
        email: "jane@example.com",
      })
    ).rejects.toThrow();
  });
});

describe("forms.submitClarityProIntake", () => {
  it("accepts valid submission and returns success", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);

    const result = await caller.forms.submitClarityProIntake({
      firstName: "Sarah",
      email: "sarah@example.com",
      clarityNeed: "Niche clarity",
      background: "Former corporate executive",
    });

    expect(result).toEqual({ success: true, notified: true, participantNotified: true });
  });

  it("works with minimal fields", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);

    const result = await caller.forms.submitClarityProIntake({
      firstName: "Sarah",
      email: "sarah@example.com",
    });

    expect(result).toEqual({ success: true, notified: true, participantNotified: true });
  });
});

describe("forms.submitContact", () => {
  it("accepts valid submission and returns success", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);

    const result = await caller.forms.submitContact({
      firstName: "John",
      lastName: "Smith",
      email: "john@example.com",
      subject: "General Inquiry",
      message: "I would like to learn more about your services.",
    });

    expect(result).toEqual({ success: true, notified: true });
  });

  it("rejects empty message", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);

    await expect(
      caller.forms.submitContact({
        firstName: "John",
        lastName: "Smith",
        email: "john@example.com",
        subject: "General Inquiry",
        message: "",
      })
    ).rejects.toThrow();
  });
});

describe("Brevo Email Formatting", () => {
  it("formats Capacity Leak Audit email correctly", () => {
    const html = formatCapacityLeakAuditEmail({
      firstName: "Jane",
      lastName: "Smith",
      email: "jane@example.com",
      role: "Founder",
      company: "Test Co",
      challenge: "Time management",
    });
    expect(html).toContain("Jane");
    expect(html).toContain("Smith");
    expect(html).toContain("jane@example.com");
    expect(html).toContain("Founder");
    expect(html).toContain("Test Co");
    expect(html).toContain("Time management");
  });

  it("formats Clarity Pro intake email correctly", () => {
    const html = formatClarityProIntakeEmail({
      firstName: "Sarah",
      email: "sarah@example.com",
      clarityNeed: "Niche clarity",
      background: "New coach starting out",
    });
    expect(html).toContain("Sarah");
    expect(html).toContain("sarah@example.com");
    expect(html).toContain("Niche clarity");
    expect(html).toContain("New coach starting out");
  });

  it("formats Contact email correctly", () => {
    const html = formatContactEmail({
      firstName: "Mark",
      lastName: "Johnson",
      email: "mark@example.com",
      subject: "Partnership inquiry",
      message: "I would like to discuss a partnership.",
    });
    expect(html).toContain("Mark");
    expect(html).toContain("Johnson");
    expect(html).toContain("mark@example.com");
    expect(html).toContain("Partnership inquiry");
    expect(html).toContain("I would like to discuss a partnership.");
  });
});

describe("forms.submitAssessmentRequest", () => {
  const audienceAnswers = {
    context: 1, directionBuyer: 2, directionProblem: 2, directionOffer: 2,
    offerMessage: 2, offerScope: 2, offerEvidence: 2,
    audienceReach: 1, audienceFit: 1, audienceConversations: 1,
    structureWorkflow: 2, structureFollowup: 2, structureTools: 2,
  };

  it("emails the same result the page shows", async () => {
    const mock = vi.mocked(sendBrevoEmail);
    mock.mockClear();
    const caller = appRouter.createCaller(createPublicContext());
    const res = await caller.forms.submitAssessmentRequest({
      firstName: "Test", email: "test@example.com", answers: audienceAnswers,
    });
    expect(res.result.primaryGap).toBe("Audience");
    expect(fileLeadWithConstance).toHaveBeenLastCalledWith(expect.objectContaining({
      email: "test@example.com", source: "Entrepreneur Assessment", notes: expect.stringContaining("Not evidence of confirmed consent."),
    }));
    const subjects = mock.mock.calls.map((c) => c[0].subject);
    expect(subjects).toContain("Test, your next business priority: Audience Gap");
    expect(subjects.some((s) => s.startsWith("Action needed"))).toBe(false);
  });

  it("alerts the owner when the result email is not accepted", async () => {
    const mock = vi.mocked(sendBrevoEmail);
    mock.mockClear();
    mock.mockImplementation(async (o) => !o.subject.includes("your next business priority"));
    const caller = appRouter.createCaller(createPublicContext());
    const res = await caller.forms.submitAssessmentRequest({
      firstName: "Test", email: "test@example.com", answers: audienceAnswers,
    });
    mock.mockResolvedValue(true);
    expect(res.participantNotified).toBe(false);
    const alert = mock.mock.calls.find((c) => c[0].subject.startsWith("Action needed"));
    expect(alert?.[0].to.email).toBe("tabitha@kingdomsolutionsai.com");
    expect(alert?.[0].subject).toContain("Audience Gap");
  });
});
