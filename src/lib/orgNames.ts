/**
 * Organisation display labels. The chain stores only a bytes32 orgCode,
 * so human-readable names live here for now (localStorage) and can be
 * swapped for a database later without touching the pages.
 */
import { isDemoMode, demo } from "./chain";
import { shortAddress } from "./format";

const KEY = "certichain-org-labels";

type LabelMap = Record<string, { name?: string; logo?: string; website?: string }>;

function readMap(): LabelMap {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as LabelMap;
  } catch {
    return {};
  }
}

export function setOrgLabel(orgCode: string, label: { name?: string; website?: string }) {
  if (typeof window === "undefined" || !orgCode || orgCode.startsWith("0x0000")) return;
  const map = readMap();
  map[orgCode] = { ...map[orgCode], ...label };
  try {
    localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

export function getOrgLabel(orgCode?: string): { name?: string; website?: string } | undefined {
  if (!orgCode || orgCode.startsWith("0x0000")) return undefined;
  const local = readMap()[orgCode];
  if (local) return local;
  if (isDemoMode()) {
    const wallet = demo().codeToWallet.get(orgCode);
    const name = wallet ? demo().orgs.get(wallet)?.name : undefined;
    if (name) return { name };
  }
  return undefined;
}

export function orgDisplayName(
  wallet?: string | null,
  orgCode?: string | null
): string {
  const label = getOrgLabel(orgCode ?? undefined);
  return label?.name ?? (shortAddress(wallet ?? undefined, 6) || "Unnamed");
}
