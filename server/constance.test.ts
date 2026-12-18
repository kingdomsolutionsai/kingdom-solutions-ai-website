import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCapacityLeakAuditNotes, fileLeadWithConstance, fileLeadToPipeline } from "./constance";
import { isRenderPreview } from "./previewSafety";
import { sendBrevoEmail } from "./brevo";

vi.mock("./previewSafety", () => ({ isRenderPreview: vi.fn(() => false) }));
vi.mock("./brevo", () => ({ sendBrevoEmail: vi.fn(async () => true), escapeHtml: (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;") }));
const secret = "fictional-website-secret-for-tests-only-1234";
const payload = { name: "Fictional Client", email: "fictional@example.test", source: "Handbook", stage: "New Lead", notes: "No marketing consent inferred." };

describe("website lead pipeline", () => {
  beforeEach(() => {
    vi.stubEnv("WEBSITE_LEAD_SECRET", secret);
    vi.stubGlobal("fetch", vi.fn());
    vi.mocked(sendBrevoEmail).mockResolvedValue(true);
    vi.mocked(isRenderPreview).mockReturnValue(false);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
  it("requires a positive acknowledgement and posts only to the existing portal", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ ok:true, created:true, duplicate:false }),{status:200}));
    expect(await fileLeadToPipeline(payload)).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, options] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("https://ksai-portal.onrender.com/api/website-lead");
    expect(options?.headers).toMatchObject({ "x-website-lead-secret": secret });
    expect(options?.redirect).toBe("error");
    expect(JSON.parse(String(options?.body))).toEqual(payload);
    expect(sendBrevoEmail).not.toHaveBeenCalled();
  });
  it("retains legacy callable name and accepts duplicate acknowledgement", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ ok:true, created:false, duplicate:true }),{status:200}));
    expect(await fileLeadWithConstance(payload)).toBe(true);
    expect(sendBrevoEmail).not.toHaveBeenCalled();
  });
  it("flags missing configuration without attempting a lead request", async () => {
    vi.stubEnv("WEBSITE_LEAD_SECRET", "");
    expect(await fileLeadToPipeline(payload)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    expect(sendBrevoEmail).toHaveBeenCalledWith(expect.objectContaining({ subject:"Action needed: Website lead not filed in Pipeline" }));
  });
  it("reports an auth error to the owner without retrying or enrolling marketing", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response("forbidden",{status:401}));
    expect(await fileLeadWithConstance(payload)).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(sendBrevoEmail).toHaveBeenCalledTimes(1);
  });
  it("treats an incomplete success response as failure", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ ok:true }),{status:200}));
    expect(await fileLeadToPipeline(payload)).toBe(false);
    expect(sendBrevoEmail).toHaveBeenCalledTimes(1);
  });
  it("handles a network timeout without claiming success", async () => {
    vi.mocked(fetch).mockRejectedValue(new Error("synthetic timeout"));
    expect(await fileLeadToPipeline(payload)).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(sendBrevoEmail).toHaveBeenCalledTimes(1);
  });
  it("preview is isolated from all live intake and exception email", async () => {
    vi.mocked(isRenderPreview).mockReturnValue(true);
    expect(await fileLeadToPipeline(payload)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    expect(sendBrevoEmail).not.toHaveBeenCalled();
  });
});
describe("buildCapacityLeakAuditNotes", () => {
  it("combines role, company, and challenge into readable text", () => {
    expect(buildCapacityLeakAuditNotes({role:"Founder",company:"Acme Inc",challenge:"Too many meetings"})).toBe("Role: Founder | Company/Ministry: Acme Inc | Biggest challenge: Too many meetings");
  });
  it("omits missing fields cleanly", () => {
    expect(buildCapacityLeakAuditNotes({role:"Founder"})).toBe("Role: Founder");
  });
  it("returns empty string when nothing is provided", () => {
    expect(buildCapacityLeakAuditNotes({})).toBe("");
  });
});
