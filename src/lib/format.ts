import { keccak256, toUtf8Bytes } from "ethers";

export function shortAddress(addr?: string | null, size = 4): string {
  if (!addr) return "";
  return `${addr.slice(0, 2 + size)}…${addr.slice(-size)}`;
}

export function shortBytes32(code?: string | null, size = 4): string {
  if (!code || code === "0x0000000000000000000000000000000000000000000000000000000000000000")
    return "—";
  return `${code.slice(0, 2 + size)}…${code.slice(-size)}`;
}

export const formatDate = (ts?: number | null): string =>
  ts && ts > 0
    ? new Date(ts * 1000).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—";

export const formatDateTime = (ts?: number | null): string =>
  ts && ts > 0
    ? new Date(ts * 1000).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

export function formatRelative(ts?: number | null): string {
  if (!ts || ts <= 0) return "—";
  const diff = Date.now() / 1000 - ts;
  const abs = Math.abs(diff);
  const units: [number, string][] = [
    [60, "second"],
    [3600, "minute"],
    [86400, "hour"],
    [2592000, "day"],
    [31536000, "month"],
    [Infinity, "year"],
  ];
  const divisors = [1, 60, 3600, 86400, 2592000, 31536000];
  let i = 0;
  while (i < units.length - 1 && units[i]![0] <= abs) i++;
  const unit = units[i]!;
  const n = Math.floor(abs / divisors[i]!);
  const label = `${n} ${unit[1]}${n !== 1 ? "s" : ""}`;
  return diff >= 0 ? `${label} ago` : `in ${label}`;
}

export function expiryExplain(expiry: number): string {
  if (!expiry) return "No expiry";
  const future = expiry * 1000 > Date.now();
  return future
    ? `Expires ${formatRelative(expiry)}`
    : `Expired ${formatRelative(expiry)}`;
}

/** keccak256("ORG-" + slug + "-" + randomHex4) */
export function generateOrgCode(slug: string): string {
  const hex = "0123456789abcdef";
  let rand = "";
  for (let i = 0; i < 4; i++)
    rand += hex[Math.floor(Math.random() * 16)];
  return keccak256(toUtf8Bytes(`ORG-${slug}-${rand}`));
}

export const isZeroAddress = (a?: string | null) =>
  !a || a === "0x0000000000000000000000000000000000000000";

/** Dates are treated as UTC midnight everywhere so they round-trip exactly. */
export const dateToUnix = (dateStr: string) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Math.floor(Date.UTC(y!, m! - 1, d!) / 1000);
};

export const unixToDateInput = (ts: number) =>
  ts > 0 ? new Date(ts * 1000).toISOString().slice(0, 10) : "";

export function downloadFile(name: string, content: string, type = "text/plain") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}
