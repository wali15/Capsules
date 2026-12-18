import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "::",
  "169.254.169.254",
  "metadata.google.internal",
]);

export function isBlockedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (BLOCKED_HOSTS.has(normalized)) return true;

  // Handle IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (normalized.startsWith("::ffff:")) {
    return isBlockedIp(normalized.slice(7));
  }

  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === "::1" || normalized === "::") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // fc00::/7
    if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) {
      return true; // fe80::/10 link-local
    }
    return false;
  }

  return false;
}

export function extractHostname(rawUrlOrHost: string): { ok: boolean; hostname?: string; reason?: string } {
  const input = rawUrlOrHost.trim();
  if (!input) return { ok: false, reason: "Host is required" };

  if (input.includes("://")) {
    try {
      const parsed = new URL(input);
      const proto = parsed.protocol.replace(":", "").toLowerCase();
      if (!["postgres", "postgresql", "libsql", "https", "rediss"].includes(proto)) {
        return { ok: false, reason: `Unsupported protocol: ${proto}` };
      }
      return { ok: true, hostname: parsed.hostname.toLowerCase() };
    } catch {
      return { ok: false, reason: "Invalid URL format" };
    }
  }

  const host = input.replace(/^\[|\]$/g, "").split(":")[0].toLowerCase();
  return { ok: true, hostname: host };
}

export function validateExternalHost(rawUrlOrHost: string): { ok: boolean; reason?: string } {
  const extracted = extractHostname(rawUrlOrHost);
  if (!extracted.ok || !extracted.hostname) return { ok: false, reason: extracted.reason };

  if (BLOCKED_HOSTS.has(extracted.hostname) || isBlockedIp(extracted.hostname)) {
    return { ok: false, reason: `Blocked internal/metadata host: ${extracted.hostname}` };
  }
  return { ok: true };
}

export async function resolveAndValidateHost(
  rawUrlOrHost: string,
  lookupFn: (hostname: string) => Promise<Array<{ address: string }>> = (h) =>
    dns.lookup(h, { all: true })
): Promise<{ ok: boolean; resolvedIps?: string[]; reason?: string }> {
  const basic = validateExternalHost(rawUrlOrHost);
  if (!basic.ok) return basic;

  const { hostname } = extractHostname(rawUrlOrHost);
  if (!hostname) return { ok: false, reason: "Missing hostname" };

  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      return { ok: false, reason: `Blocked IP address: ${hostname}` };
    }
    return { ok: true, resolvedIps: [hostname] };
  }

  try {
    const records = await lookupFn(hostname);
    if (!records || records.length === 0) {
      return { ok: false, reason: "DNS resolution returned no addresses" };
    }
    for (const rec of records) {
      if (isBlockedIp(rec.address)) {
        return { ok: false, reason: `DNS resolved to blocked IP: ${rec.address}` };
      }
    }
    return { ok: true, resolvedIps: records.map((r) => r.address) };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : "DNS resolution failed",
    };
  }
}
