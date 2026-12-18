import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { fileLeadWithConstance } from "./constance";
import { sendBrevoEmail } from "./brevo";
import { requestDoi } from "./marketingDoi";
import { HANDBOOK_PDF_PATH } from "../shared/handbook";

// Isolate lead filing from transactional email/consent assertions.
// The separate constance.test.ts suite exercises the real transport and owner exception alerts.
vi.mock("./constance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./constance")>();
  return { ...actual, fileLeadWithConstance: vi.fn().mockResolvedValue(false) };
});

vi.mock("./brevo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./brevo")>();
  return { ...actual, sendBrevoEmail: vi.fn().mockResolvedValue(true) };
});
vi.mock("./marketingDoi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./marketingDoi")>();
  return { ...actual, requestDoi: vi.fn() };
});

const caller = appRouter.createCaller({
  user: null,
  req: { protocol: "https", headers: {} } as TrpcContext["req"],
  res: { clearCookie: () => {} } as unknown as TrpcContext["res"],
});
const send = vi.mocked(sendBrevoEmail);
const doi = vi.mocked(requestDoi);
const lead = { firstName: "Mary", email: "mary@example.com", source: "handbook" as const };
const subjects = () => send.mock.calls.map(([o]) => o.subject);
const toVisitor = () => send.mock.calls.filter(([o]) => o.to.email === lead.email);

describe("Handbook delivery", () => {
  beforeEach(() => { send.mockReset().mockResolvedValue(true); doi.mockReset(); vi.stubEnv("HANDBOOK_DOI_TEMPLATE_ID", "999"); });
  afterEach(() => vi.unstubAllEnvs());

  it("delivers through the Handbook confirmation email for a new lead", async () => {
    doi.mockResolvedValue("sent");
    const result = await caller.forms.submitHandbookRequest(lead);
    expect(result.delivery).toBe("confirm");
    expect(fileLeadWithConstance).toHaveBeenLastCalledWith(expect.objectContaining({
      email: lead.email, source: "Handbook", notes: expect.stringContaining("Not evidence of confirmed consent."),
    }));
    expect(doi).toHaveBeenCalledWith(
      { email: lead.email, firstName: "Mary", listId: 43 },
      { templateId: 999, redirectPath: "/handbook-download" },
    );
    expect(toVisitor()).toHaveLength(0);
    expect(subjects()).toEqual(["New Handbook Download | Kingdom Solutions Business & AI™"]);
  });

  it("emails the Handbook directly to someone already subscribed", async () => {
    doi.mockResolvedValue("already_subscribed");
    const result = await caller.forms.submitHandbookRequest(lead);
    expect(result.delivery).toBe("direct");
    expect(toVisitor()).toHaveLength(1);
    expect(toVisitor()[0][0].htmlContent).toContain(HANDBOOK_PDF_PATH);
    expect(subjects()).not.toContainEqual(expect.stringMatching(/Action needed/));
  });

  it("emails the Handbook to someone who unsubscribed without re-subscribing her", async () => {
    doi.mockResolvedValue("not_eligible");
    const result = await caller.forms.submitHandbookRequest(lead);
    expect(result.delivery).toBe("direct");
    expect(toVisitor()).toHaveLength(1);
  });

  it("emails the Handbook and alerts Tabitha when confirmation cannot be requested", async () => {
    doi.mockResolvedValue("unavailable");
    const result = await caller.forms.submitHandbookRequest(lead);
    expect(result.delivery).toBe("direct");
    expect(toVisitor()).toHaveLength(1);
    expect(subjects()).toContain("Action needed: Handbook sent without confirmation | Mary");
  });

  it("tells her and alerts Tabitha when the Handbook email fails too", async () => {
    doi.mockResolvedValue("unavailable");
    send.mockImplementation(async (o) => o.to.email !== lead.email);
    const result = await caller.forms.submitHandbookRequest(lead);
    expect(result.delivery).toBe("failed");
    expect(subjects()).toContain("Action needed: Handbook not delivered | Mary");
  });

  it("does not send a second email when she asks again within minutes", async () => {
    doi.mockResolvedValue("pending");
    const result = await caller.forms.submitHandbookRequest(lead);
    expect(result.delivery).toBe("confirm");
    expect(toVisitor()).toHaveLength(0);
  });
});

describe("Handbook delivery for plus addresses", () => {
  beforeEach(() => { send.mockReset().mockResolvedValue(true); doi.mockReset(); });
  it("emails the Handbook directly without an alert", async () => {
    doi.mockResolvedValue("unsupported_address");
    const result = await caller.forms.submitHandbookRequest({ ...lead, email: "mary+books@example.com" });
    expect(result.delivery).toBe("direct");
    expect(send.mock.calls.filter(([o]) => o.to.email === "mary+books@example.com")).toHaveLength(1);
    expect(subjects()).not.toContainEqual(expect.stringMatching(/Action needed/));
  });
});
