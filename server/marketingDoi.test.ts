import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listForAssessment, requestDoi, requestMarketingConsent } from "./marketingDoi";

const fetchMock = vi.fn();
let sequence = 0;
const input = (marketingConsent = true) => ({
  email: `test-${++sequence}@example.com`, firstName: "Test", marketingConsent, listId: 33,
});
describe("Optional business marketing consent", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("BREVO_API_KEY", "test-only");
    vi.stubEnv("MARKETING_DOI_ENABLED", "true");
    vi.stubEnv("IS_PULL_REQUEST", "false");
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("uses the server-calculated list for each result", () => {
    expect(listForAssessment({ primaryGap: "Direction", structureType: null })).toBe(33);
    expect(listForAssessment({ primaryGap: "Offer", structureType: null })).toBe(34);
    expect(listForAssessment({ primaryGap: "Audience", structureType: null })).toBe(35);
    expect(listForAssessment({ primaryGap: "Structure", structureType: "foundation" })).toBe(36);
    expect(listForAssessment({ primaryGap: "Structure", structureType: "operations" })).toBe(37);
    expect(listForAssessment({ primaryGap: null, structureType: null })).toBe(43);
  });
  it("never contacts the marketing API without explicit consent", async () => {
    expect(await requestMarketingConsent(input(false))).toBe("not_requested");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("has a disabled-by-default launch switch", async () => {
    vi.stubEnv("MARKETING_DOI_ENABLED", "");
    expect(await requestMarketingConsent(input())).toBe("unavailable");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each([[27], [33], [43], [44]])("does not resubscribe contacts already in protected lists", async (listId) => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ emailBlacklisted: false, listIds: [listId] })));
    expect(await requestMarketingConsent(input())).toBe("check_inbox");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("does not override an unsubscribe", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ emailBlacklisted: true, listIds: [] })));
    expect(await requestMarketingConsent(input())).toBe("check_inbox");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("requests DOI for a new lead without adding a contact directly", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(new Response(null, { status: 201 }));
    const lead = input();
    expect(await requestMarketingConsent(lead)).toBe("check_inbox");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, options] = fetchMock.mock.calls[1];
    expect(url).toBe("https://api.brevo.com/v3/contacts/doubleOptinConfirmation");
    expect(JSON.parse(options.body)).toMatchObject({ email: lead.email, includeListIds: [33], templateId: 312 });
    // A repeated submission cannot send another confirmation during the cooldown.
    expect(await requestMarketingConsent(lead)).toBe("check_inbox");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("permits only the configured test address and inactive gap list in Render previews", async () => {
    vi.stubEnv("IS_PULL_REQUEST", "true");
    vi.stubEnv("RENDER_EXTERNAL_URL", "https://test-preview.onrender.com");
    const lead = input();
    vi.stubEnv("FUNNEL_PREVIEW_TEST_EMAIL", "");
    expect(await requestMarketingConsent(lead)).toBe("unavailable");
    vi.stubEnv("FUNNEL_PREVIEW_TEST_EMAIL", lead.email);
    expect(await requestMarketingConsent({ ...lead, listId: 43 })).toBe("unavailable");
    expect(await requestMarketingConsent(input())).toBe("unavailable");
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(new Response(null, { status: 201 }));
    expect(await requestMarketingConsent(lead)).toBe("check_inbox");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).redirectionUrl).toBe("https://test-preview.onrender.com/subscribe-confirmed");
  });
  it("fails closed when the contact lookup fails", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect(await requestMarketingConsent(input())).toBe("unavailable");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("does not claim confirmation was sent when Brevo rejects the request", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(new Response(null, { status: 400 }));
    expect(await requestMarketingConsent(input())).toBe("unavailable");
  });
});

describe("Detailed confirmation outcomes", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("BREVO_API_KEY", "test-only");
    vi.stubEnv("MARKETING_DOI_ENABLED", "true");
    vi.stubEnv("IS_PULL_REQUEST", "false");
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const who = () => ({ email: `doi-${++sequence}@example.com`, firstName: "Test", listId: 43 });
  const contact = (body: object) => ({ ok: true, status: 200, json: async () => body });

  it("reports existing subscribers without sending anything", async () => {
    fetchMock.mockResolvedValueOnce(contact({ emailBlacklisted: false, listIds: [43], attributes: {} }));
    expect(await requestDoi(who(), { templateId: 500 })).toBe("already_subscribed");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never re-subscribes someone who unsubscribed", async () => {
    fetchMock.mockResolvedValueOnce(contact({ emailBlacklisted: true, listIds: [], attributes: {} }));
    expect(await requestDoi(who(), { templateId: 500 })).toBe("not_eligible");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses the given template and return page", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 404 }).mockResolvedValueOnce({ ok: true, status: 201 });
    expect(await requestDoi(who(), { templateId: 500, redirectPath: "/handbook-download" })).toBe("sent");
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body.templateId).toBe(500);
    expect(body.includeListIds).toEqual([43]);
    expect(body.redirectionUrl).toBe("https://www.kingdomsolutionsai.com/handbook-download");
  });

  it("is unavailable when the Handbook template is not configured", async () => {
    expect(await requestDoi(who(), { templateId: 0 })).toBe("unavailable");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Plus addresses", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("BREVO_API_KEY", "test-only");
    vi.stubEnv("MARKETING_DOI_ENABLED", "true");
    vi.stubEnv("IS_PULL_REQUEST", "false");
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  it("never requests a confirmation Brevo cannot complete", async () => {
    expect(await requestDoi({ email: "mary+books@example.com", firstName: "M", listId: 43 }, { templateId: 500 })).toBe("unsupported_address");
    expect(await requestMarketingConsent({ email: "mary+news@example.com", firstName: "M", marketingConsent: true, listId: 33 })).toBe("unavailable");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
