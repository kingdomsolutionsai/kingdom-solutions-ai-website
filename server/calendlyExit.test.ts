import crypto from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FAST_TRACK_EVENT_TYPE, handleCalendlyWebhook, verifyCalendlySignature } from "./calendlyExit";

const key = "test-signing-key";
const sign = (body: string, t = Math.floor(Date.now() / 1000)) =>
  `t=${t},v1=${crypto.createHmac("sha256", key).update(`${t}.${body}`).digest("hex")}`;

function call(body: object, header?: string) {
  const raw = JSON.stringify(body);
  const req = { rawBody: Buffer.from(raw), body, get: () => header ?? sign(raw) } as any;
  const res = { code: 0, status(c: number) { this.code = c; return this; }, json() { return this; } } as any;
  return handleCalendlyWebhook(req, res).then(() => res.code);
}
const booking = (eventType = FAST_TRACK_EVENT_TYPE) => ({
  event: "invitee.created",
  payload: { email: "Mary@Example.com", scheduled_event: { event_type: eventType } },
});

describe("Calendly booking exit", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ ok: true, status: 201 });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("CALENDLY_SIGNING_KEY", key);
    vi.stubEnv("BREVO_API_KEY", "test-only");
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("adds a Fast Track booking to the booked list", async () => {
    expect(await call(booking())).toBe(200);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toEqual({ email: "mary@example.com", listIds: [45], updateEnabled: true });
  });

  it("ignores other call types", async () => {
    expect(await call(booking("https://api.calendly.com/event_types/other"))).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unsigned or tampered notifications", async () => {
    expect(await call(booking(), "t=1,v1=00")).toBe(401);
    expect(await call(booking(), sign('{"other":true}'))).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects old signatures", () => {
    const raw = "{}";
    const old = Math.floor(Date.now() / 1000) - 3600;
    expect(verifyCalendlySignature(raw, sign(raw, old), key)).toBe(false);
    expect(verifyCalendlySignature(raw, sign(raw), key)).toBe(true);
  });
});
