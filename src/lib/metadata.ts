/**
 * Metadata resolution: fetch ERC-721 metadata JSON from an ipfs:// or
 * https:// URI, with gateway fallbacks and a timeout. Demo URIs resolve
 * against the in-memory demo chain.
 */
import { CONFIG } from "@/config/contracts";
import { isDemoMode, demo } from "./chain";
import type { CertMetadata } from "./types";


const str = (v: unknown, max = 300): string | undefined =>
  typeof v === "string" ? v.slice(0, max) : typeof v === "number" ? String(v) : undefined;

/** Coerce untrusted metadata JSON into a safe, all-strings shape. */
function sanitizeMeta(raw: unknown): CertMetadata | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const out: CertMetadata = {};
  for (const k of ["name", "description", "image", "student_name", "issuer_name", "course", "grade", "issue_date"] as const) {
    const v = str(r[k], k === "description" ? 2000 : 300);
    if (v) out[k] = v;
  }
  if (Array.isArray(r["attributes"])) {
    out.attributes = r["attributes"].slice(0, 30).flatMap((a) => {
      if (!a || typeof a !== "object") return [];
      const t = str((a as Record<string, unknown>)["trait_type"], 60);
      const v = str((a as Record<string, unknown>)["value"], 200);
      return t && v !== undefined ? [{ trait_type: t, value: v }] : [];
    });
  }
  return out;
}


const cache = new Map<string, CertMetadata | null>();

export async function fetchMetadata(uri: string): Promise<CertMetadata | null> {
  if (!uri) return null;
  if (cache.has(uri)) return cache.get(uri)!;
  let meta: CertMetadata | null = null;
  try {
     if (uri.startsWith("demo://")) {
      meta = demo().getMetadata(uri);
    } else if (uri.startsWith("data:application/json")) {
      meta = sanitizeMeta(decodeDataUri(uri));
    } else {
      meta = await fetchWithFallbacks(uri);
    }
  } catch {
    meta = null;
  }
  if (meta) cache.set(uri, meta); // never cache failures
  return meta;
}


function decodeDataUri(uri: string): unknown {
  const comma = uri.indexOf(",");
  if (comma < 0) return null;
  const head = uri.slice(0, comma);
  const body = uri.slice(comma + 1);
  try {
    if (head.includes(";base64")) {
      const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes));
    }
    return JSON.parse(decodeURIComponent(body));
  } catch {
    return null;
  }
}

async function fetchWithFallbacks(uri: string): Promise<CertMetadata | null> {
  const path = uri.replace(/^ipfs:\/\//, "").replace(/^https?:\/\/[^/]+\/ipfs\//, "");
  const direct = /^https?:\/\//.test(uri) && !/\/ipfs\//.test(uri);
  const targets = direct
    ? [uri]
    : [CONFIG.ipfsGateway, ...CONFIG.ipfsGatewayFallbacks].map((gw) => gw + path);
  for (const url of targets) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), CONFIG.ipfsTimeout);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) continue;
      const clean = sanitizeMeta(await res.json());
      if (clean) return clean;
    } catch {
      /* try next */
    }
  }
  return null;
}

export const metaTitle = (m: CertMetadata | null, fallback: string) =>
  m?.name?.trim() || fallback;

export const metaImageHttp = (m: CertMetadata | null): string | null => {
  if (!m?.image) return null;
  if (m.image.startsWith("demo://") || m.image.startsWith("data:")) return m.image;
  if (m.image.startsWith("http")) return m.image;
  return `${CONFIG.ipfsGateway}${m.image.replace(/^ipfs:\/\//, "")}`;
};
