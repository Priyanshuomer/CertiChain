/** Tiny signed session token (HMAC-SHA256). Works in browsers, Node 20 and Workers. */
const enc = new TextEncoder();
const dec = new TextDecoder();
const buf = (u: Uint8Array) => u as unknown as BufferSource;

function toB64u(bytes: Uint8Array): string {
  let s = "";
  bytes.forEach((b) => {
    s += String.fromCharCode(b);
  });
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64u(s: string): Uint8Array {
  const p = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(p + "=".repeat((4 - (p.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

const hmacKey = (secret: string) =>
  crypto.subtle.importKey("raw", buf(enc.encode(secret)), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export interface SessionClaims {
  /** wallet, lowercase */
  w: string;
  /** expiry, ms since epoch */
  exp: number;
}

export async function issueToken(claims: SessionClaims, secret: string): Promise<string> {
  const body = toB64u(enc.encode(JSON.stringify(claims)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), buf(enc.encode(body)));
  return `${body}.${toB64u(new Uint8Array(sig))}`;
}

export async function readToken(token: string, secret: string): Promise<SessionClaims | null> {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), buf(fromB64u(sig)), buf(enc.encode(body)));
    if (!ok) return null;
    const c = JSON.parse(dec.decode(fromB64u(body))) as SessionClaims;
    return typeof c.w === "string" && typeof c.exp === "number" ? c : null;
  } catch {
    return null;
  }
}