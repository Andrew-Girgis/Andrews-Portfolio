import { VisitAttribution } from "./types";

const OWN_HOSTS = new Set([
  "girg.is",
  "www.girg.is",
  "andrew-girgis.com",
  "www.andrew-girgis.com",
  "localhost",
  "127.0.0.1",
]);

const MAX_PATH_CHARS = 200;
const MAX_REFERRER_CHARS = 300;
const MAX_UTM_CHARS = 120;

export interface SanitizedVisitAttribution {
  landingPage: string | null;
  referrer: string | null;
  referrerHost: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
}

function cleanText(value: unknown, maxChars: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxChars);
}

function sanitizePath(value: unknown): string | null {
  const cleaned = cleanText(value, MAX_PATH_CHARS);
  if (!cleaned || !cleaned.startsWith("/")) return null;
  const pathOnly = cleaned.split(/[?#]/, 1)[0];
  return pathOnly || "/";
}

function sanitizeReferrer(value: unknown): { referrer: string | null; referrerHost: string | null } {
  const cleaned = cleanText(value, MAX_REFERRER_CHARS * 2);
  if (!cleaned) return { referrer: null, referrerHost: null };

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { referrer: null, referrerHost: null };
    }
    const host = parsed.hostname.toLowerCase();
    if (!host || OWN_HOSTS.has(host)) {
      return { referrer: null, referrerHost: null };
    }
    const safeOrigin = `${parsed.protocol}//${host}${parsed.port ? `:${parsed.port}` : ""}`;
    const safeUrl = `${safeOrigin}${parsed.pathname}`.slice(0, MAX_REFERRER_CHARS);
    return {
      referrer: safeUrl,
      referrerHost: host.slice(0, MAX_UTM_CHARS),
    };
  } catch {
    return { referrer: null, referrerHost: null };
  }
}

export function sanitizeVisitAttribution(
  input: VisitAttribution | unknown,
  fallbackPage?: string
): SanitizedVisitAttribution {
  const raw = input && typeof input === "object" && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};

  const { referrer, referrerHost } = sanitizeReferrer(raw.referrer);

  return {
    landingPage: sanitizePath(raw.landingPage) ?? sanitizePath(fallbackPage),
    referrer,
    referrerHost,
    utmSource: cleanText(raw.utmSource, MAX_UTM_CHARS),
    utmMedium: cleanText(raw.utmMedium, MAX_UTM_CHARS),
    utmCampaign: cleanText(raw.utmCampaign, MAX_UTM_CHARS),
  };
}
