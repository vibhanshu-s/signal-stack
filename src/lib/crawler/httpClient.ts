import robotsParser from "robots-parser";

const USER_AGENT =
  "Mozilla/5.0 (compatible; SignalStackBot/1.0; +https://signal-stack.local/bot)";

interface RobotsCacheEntry {
  fetchedAt: number;
  parser: ReturnType<typeof robotsParser> | null;
}

const robotsCache = new Map<string, RobotsCacheEntry>();
const hostLastRequestAt = new Map<string, number>();

const ROBOTS_TTL_MS = 30 * 60 * 1000;
const MIN_HOST_DELAY_MS = 500;

export function normalizeWebsiteUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("Website URL is required");
  const withProto = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  const parsed = new URL(withProto);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https URLs are supported");
  }
  return parsed.toString();
}

export function assertSafePublicUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Disallowed protocol: ${parsed.protocol}`);
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    host.startsWith("169.254.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new Error(`Blocked private or loopback host: ${host}`);
  }
  return parsed;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function enforceHostRateLimit(hostname: string): Promise<void> {
  const last = hostLastRequestAt.get(hostname) ?? 0;
  const elapsed = Date.now() - last;
  if (elapsed < MIN_HOST_DELAY_MS) {
    await sleep(MIN_HOST_DELAY_MS - elapsed);
  }
  hostLastRequestAt.set(hostname, Date.now());
}

export async function isRobotsAllowed(targetUrl: string): Promise<boolean> {
  let parsed: URL;
  try {
    parsed = assertSafePublicUrl(targetUrl);
  } catch {
    return false;
  }

  const origin = parsed.origin;
  const cached = robotsCache.get(origin);
  if (cached && Date.now() - cached.fetchedAt < ROBOTS_TTL_MS) {
    if (!cached.parser) return true;
    return cached.parser.isAllowed(targetUrl, USER_AGENT) !== false;
  }

  const robotsUrl = `${origin}/robots.txt`;
  try {
    await enforceHostRateLimit(parsed.hostname);
    const res = await fetch(robotsUrl, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(7000),
      redirect: "follow",
    });
    if (!res.ok) {
      robotsCache.set(origin, { fetchedAt: Date.now(), parser: null });
      return true;
    }
    const text = await res.text();
    const parser = robotsParser(robotsUrl, text);
    robotsCache.set(origin, { fetchedAt: Date.now(), parser });
    return parser.isAllowed(targetUrl, USER_AGENT) !== false;
  } catch {
    robotsCache.set(origin, { fetchedAt: Date.now(), parser: null });
    return true;
  }
}

export interface PoliteFetchResult {
  ok: boolean;
  robotsAllowed: boolean;
  statusCode: number | null;
  finalUrl: string;
  contentType: string;
  body: string;
  error?: string;
}

export async function politeFetch(
  targetUrl: string,
  options?: { bypassRobotsCheck?: boolean; timeoutMs?: number; accept?: string }
): Promise<PoliteFetchResult> {
  let parsed: URL;
  try {
    parsed = assertSafePublicUrl(targetUrl);
  } catch (err) {
    return {
      ok: false,
      robotsAllowed: false,
      statusCode: null,
      finalUrl: targetUrl,
      contentType: "",
      body: "",
      error: err instanceof Error ? err.message : "Invalid URL",
    };
  }

  if (!options?.bypassRobotsCheck) {
    const allowed = await isRobotsAllowed(targetUrl);
    if (!allowed) {
      return {
        ok: false,
        robotsAllowed: false,
        statusCode: null,
        finalUrl: targetUrl,
        contentType: "",
        body: "",
        error: "Disallowed by target site's robots.txt",
      };
    }
  }

  try {
    await enforceHostRateLimit(parsed.hostname);
    const res = await fetch(targetUrl, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept:
          options?.accept ??
          "text/html,application/xhtml+xml,application/xml,application/rss+xml,application/json;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(options?.timeoutMs ?? 12000),
    });

    const contentType = res.headers.get("content-type") ?? "";
    const body = await res.text();
    const finalUrl = res.url || targetUrl;

    if (!res.ok) {
      return {
        ok: false,
        robotsAllowed: true,
        statusCode: res.status,
        finalUrl,
        contentType,
        body: body.slice(0, 4000),
        error: `HTTP ${res.status} ${res.statusText}`.trim(),
      };
    }

    return {
      ok: true,
      robotsAllowed: true,
      statusCode: res.status,
      finalUrl,
      contentType,
      body,
    };
  } catch (err) {
    return {
      ok: false,
      robotsAllowed: true,
      statusCode: null,
      finalUrl: targetUrl,
      contentType: "",
      body: "",
      error: err instanceof Error ? err.message : "Network fetch failed",
    };
  }
}
