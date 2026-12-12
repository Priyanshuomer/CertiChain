/** Recent public verifications, kept in localStorage (last 5). */

export interface RecentVerify {
  tokenId: number;
  ts: number;
  title?: string;
}

const KEY = "certichain-recent-verifications";

export function getRecentVerifications(): RecentVerify[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as RecentVerify[];
    return Array.isArray(raw) ? raw.slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function pushRecentVerification(entry: RecentVerify): void {
  if (typeof window === "undefined") return;
  try {
    const next = [entry, ...getRecentVerifications().filter((r) => r.tokenId !== entry.tokenId)];
    localStorage.setItem(KEY, JSON.stringify(next.slice(0, 5)));
  } catch {
    /* ignore */
  }
}
