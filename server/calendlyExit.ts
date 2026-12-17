import crypto from "crypto";
import type { Request, Response } from "express";
import { isRenderPreview } from "./previewSafety";

/**
 * Strategy Call exit. When someone books the Business Fast Track Strategy
 * Call, Calendly notifies this site and she is added to a Brevo list that
 * stops the evergreen and gap sequences, so she no longer gets "book a call"
 * emails. Only Calendly's signed notifications are accepted.
 */
export const BOOKED_CALL_LIST = 45;
export const FAST_TRACK_EVENT_TYPE = "https://api.calendly.com/event_types/671ee53d-15a1-4a34-8dd1-63f1bed74178";
export const WEBHOOK_PATH = "/api/calendly/webhook";
const WEBHOOK_URL = `https://www.kingdomsolutionsai.com${WEBHOOK_PATH}`;
const CALENDLY = "https://api.calendly.com";
const MAX_AGE_SECONDS = 5 * 60;

/** The webhook signing key is derived from the access token, so only one secret is stored. */
export function signingKey(): string {
  if (process.env.CALENDLY_SIGNING_KEY) return process.env.CALENDLY_SIGNING_KEY;
  const token = process.env.CALENDLY_TOKEN;
  return token ? crypto.createHmac("sha256", token).update("ksai-calendly-webhook-signing").digest("hex") : "";
}

export function verifyCalendlySignature(rawBody: string, header: string | undefined, key: string, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (!header || !key) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=") as [string, string]));
  const t = Number(parts.t);
  if (!parts.v1 || !Number.isFinite(t) || Math.abs(nowSeconds - t) > MAX_AGE_SECONDS) return false;
  const expected = crypto.createHmac("sha256", key).update(`${parts.t}.${rawBody}`).digest("hex");
  const given = Buffer.from(parts.v1, "hex");
  const want = Buffer.from(expected, "hex");
  return given.length === want.length && crypto.timingSafeEqual(given, want);
}

export async function addToBookedList(email: string): Promise<boolean> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) return false;
  try {
    const response = await fetch("https://api.brevo.com/v3/contacts", {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ email: email.trim().toLowerCase(), listIds: [BOOKED_CALL_LIST], updateEnabled: true }),
    });
    if (!response.ok) console.warn("[Calendly exit] Brevo list update failed:", response.status);
    return response.ok;
  } catch {
    console.warn("[Calendly exit] Brevo list update unavailable.");
    return false;
  }
}

type BookingPayload = { event?: string; payload?: { email?: string; scheduled_event?: { event_type?: string } } };

export async function handleCalendlyWebhook(req: Request & { rawBody?: Buffer }, res: Response) {
  const key = signingKey();
  const raw = req.rawBody?.toString("utf8") ?? "";
  if (!verifyCalendlySignature(raw, req.get("Calendly-Webhook-Signature"), key)) {
    res.status(401).json({ ok: false });
    return;
  }
  const body = req.body as BookingPayload;
  const email = body.payload?.email;
  if (body.event === "invitee.created" && body.payload?.scheduled_event?.event_type === FAST_TRACK_EVENT_TYPE && email) {
    const added = await addToBookedList(email);
    console.log(`[Calendly exit] Fast Track booking received; added to booked list: ${added}`);
  }
  // Always acknowledge a verified notification so Calendly does not retry.
  res.status(200).json({ ok: true });
}

async function calendly(path: string, init: RequestInit = {}) {
  const response = await fetch(path.startsWith("http") ? path : `${CALENDLY}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.CALENDLY_TOKEN}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Calendly ${response.status} on ${(init.method || "GET")} ${path.replace(CALENDLY, "").split("?")[0]}`);
  return response.json() as Promise<any>;
}

/**
 * Runs at startup on the live site. Makes sure Calendly is set to notify this
 * site, then adds anyone with an upcoming Fast Track call to the booked list.
 * Safe to run on every deploy.
 */
export async function setUpCalendlyExit(): Promise<void> {
  if (isRenderPreview() || process.env.NODE_ENV !== "production") return;
  if (!process.env.CALENDLY_TOKEN) {
    console.warn("[Calendly exit] Not configured; skipping.");
    return;
  }
  let me: any;
  try {
    me = (await calendly("/users/me")).resource;
  } catch (error) {
    console.warn("[Calendly exit] Setup failed:", error instanceof Error ? error.message : "unknown");
    return;
  }
  try {
    const scope = `organization=${encodeURIComponent(me.current_organization)}&user=${encodeURIComponent(me.uri)}&scope=user`;
    const subs = await calendly(`/webhook_subscriptions?${scope}&count=100`);
    const exists = (subs.collection || []).some((s: any) => s.callback_url === WEBHOOK_URL && s.state === "active");
    if (!exists) {
      await calendly("/webhook_subscriptions", {
        method: "POST",
        body: JSON.stringify({
          url: WEBHOOK_URL,
          events: ["invitee.created"],
          organization: me.current_organization,
          user: me.uri,
          scope: "user",
          signing_key: signingKey(),
        }),
      });
      console.log("[Calendly exit] Booking notification registered.");
    } else {
      console.log("[Calendly exit] Booking notification already registered.");
    }
  } catch (error) {
    console.warn("[Calendly exit] Webhook setup failed:", error instanceof Error ? error.message : "unknown");
  }
  try {
    const events = await calendly(`/scheduled_events?user=${encodeURIComponent(me.uri)}&status=active&min_start_time=${encodeURIComponent(new Date().toISOString())}&count=100`);
    let added = 0;
    for (const event of events.collection || []) {
      if (event.event_type !== FAST_TRACK_EVENT_TYPE) continue;
      const invitees = await calendly(`${event.uri}/invitees?status=active&count=100`);
      for (const invitee of invitees.collection || []) {
        if (invitee.email && await addToBookedList(invitee.email)) added++;
      }
    }
    console.log(`[Calendly exit] Upcoming Fast Track bookings synced: ${added}`);
  } catch (error) {
    console.warn("[Calendly exit] Booking sync failed:", error instanceof Error ? error.message : "unknown");
  }
}
