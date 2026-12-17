export function isRenderPreview(): boolean {
  return process.env.IS_PULL_REQUEST === "true";
}

export function permitsPreviewEmail(email: string): boolean {
  if (!isRenderPreview()) return true;
  const allowed = process.env.FUNNEL_PREVIEW_TEST_EMAIL?.trim().toLowerCase();
  return Boolean(allowed && email.trim().toLowerCase() === allowed);
}

export function siteOrigin(): string | null {
  if (!isRenderPreview()) return "https://www.kingdomsolutionsai.com";
  try {
    const url = new URL(process.env.RENDER_EXTERNAL_URL || "");
    return url.protocol === "https:" && url.hostname.endsWith(".onrender.com") && !url.username && !url.password ? url.origin : null;
  } catch {
    return null;
  }
}
