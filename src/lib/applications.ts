import { createServerFn } from "@tanstack/react-start";
import { ethers } from "ethers";
import { z } from "zod";
import { CONFIG } from "@/config/contracts";
import { REGISTRY_ABI } from "@/abi";
import { LOGIN_MAX_AGE_MS, SESSION_TTL_MS, loginMessage } from "./signed-auth";
import { issueToken, readToken } from "./session-token";

export const INSTITUTE_TYPES = ["University", "College", "School", "Training institute", "Company", "Government body", "Other"] as const;
export const DOC_MIMES = ["application/pdf", "image/png", "image/jpeg"] as const;
export const MAX_DOCS = 3;
export const MAX_DOC_BYTES = 2_000_000;

const req = (min: number, max: number, msg: string) =>
  z.string().trim().min(min, msg).max(max, `Keep it under ${max} characters`);
const opt = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`);

export const applicationFields = z.object({
  instituteName: req(3, 150, "Enter the full institute name"),
  instituteType: z.enum(INSTITUTE_TYPES),
  registrationNumber: req(3, 80, "Enter the registration or accreditation number"),
  country: req(2, 80, "Enter the country"),
  state: opt(80),
  city: req(2, 80, "Enter the city"),
  address: req(5, 250, "Enter the full address"),
  website: opt(200).refine((v) => v === "" || /^https?:\/\/\S+\.\S+$/.test(v), "Website must start with http:// or https://"),
  contactName: req(2, 100, "Enter the contact person's name"),
  contactEmail: z.string().trim().email("Enter a valid email").max(150),
  contactPhone: opt(30),
  description: opt(500),
});
export type ApplicationFields = z.infer<typeof applicationFields>;

export type ApplicationStatus = "pending" | "approved" | "rejected";

export interface ApplicationDoc {
  name: string;
  mime: string;
  size: number;
  path: string;
  url?: string | undefined;
}

export interface ApplicationRecord extends ApplicationFields {
  id: string;
  wallet: string;
  orgCode: string;
  status: ApplicationStatus;
  documents: ApplicationDoc[];
  rejectionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  txHash: string | null;
  attempt: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicOrgProfile {
  instituteName: string;
  instituteType: string;
  country: string;
  city: string;
  website: string;
  description: string;
}

export interface PublicProfileRow {
  wallet: string;
  instituteName: string;
  instituteType: string;
  city: string;
  country: string;
}

const wallet42 = z.string().regex(/^0x[0-9a-fA-F]{40}$/);
const tokenField = z.string().min(20).max(600);

const loginSchema = z.object({ wallet: wallet42, timestamp: z.number(), signature: z.string().max(200) });
const docSchema = z.object({
  name: z.string().max(100),
  mime: z.enum(DOC_MIMES),
  size: z.number().int().max(MAX_DOC_BYTES),
  base64: z.string().max(Math.ceil((MAX_DOC_BYTES * 4) / 3) + 16),
});
const submitSchema = z.object({ token: tokenField, fields: applicationFields, documents: z.array(docSchema).min(1).max(MAX_DOCS) });
const tokenOnly = z.object({ token: tokenField });
const reviewSchema = z.object({
  token: tokenField,
  id: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().max(500),
  txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/).optional(),
});
const walletOnly = z.object({ wallet: wallet42 });

// ── Supabase over REST (no extra dependency, works on Workers) ──

interface Row {
  id: string;
  wallet: string;
  org_code: string;
  status: ApplicationStatus;
  institute_name: string;
  institute_type: string;
  registration_number: string;
  country: string;
  state: string;
  city: string;
  address: string;
  website: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  description: string;
  documents: ApplicationDoc[];
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  tx_hash: string | null;
  attempt: number;
  created_at: string;
  updated_at: string;
}

function cfg() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  return url && key ? { url: url.replace(/\/$/, ""), key } : null;
}
function requireCfg() {
  const c = cfg();
  if (!c) throw new Error("The backend is not configured yet. Contact the administrator.");
  return c;
}
function secret(): string {
  const s = process.env["SESSION_SECRET"] ?? process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!s) throw new Error("The backend is not configured yet. Contact the administrator.");
  return s;
}
const headers = (c: { key: string }) => ({ apikey: c.key, Authorization: `Bearer ${c.key}` });

async function rest(method: string, path: string, body?: unknown): Promise<void> {
  const c = requireCfg();
  const res = await fetch(`${c.url}/rest/v1/${path}`, {
    method,
    headers: { ...headers(c), "Content-Type": "application/json", Prefer: "return=minimal" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(`Database error (${res.status}).`);
}
async function select<T>(path: string): Promise<T> {
  const c = requireCfg();
  const res = await fetch(`${c.url}/rest/v1/${path}`, { headers: headers(c) });
  if (!res.ok) throw new Error(`Database error (${res.status}).`);
  return (await res.json()) as T;
}
async function byWallet(wallet: string): Promise<Row | null> {
  return (await select<Row[]>(`org_applications?wallet=eq.${wallet}&select=*`))[0] ?? null;
}
async function byId(id: string): Promise<Row | null> {
  return (await select<Row[]>(`org_applications?id=eq.${id}&select=*`))[0] ?? null;
}

const toRecord = (r: Row, urls?: Map<string, string>): ApplicationRecord => ({
  id: r.id,
  wallet: r.wallet,
  orgCode: r.org_code,
  status: r.status,
  instituteName: r.institute_name,
  instituteType: r.institute_type as ApplicationFields["instituteType"],
  registrationNumber: r.registration_number,
  country: r.country,
  state: r.state,
  city: r.city,
  address: r.address,
  website: r.website,
  contactName: r.contact_name,
  contactEmail: r.contact_email,
  contactPhone: r.contact_phone,
  description: r.description,
  documents: (r.documents ?? []).map((d) => ({ ...d, ...(urls?.get(d.path) ? { url: urls.get(d.path) } : {}) })),
  rejectionReason: r.rejection_reason,
  reviewedBy: r.reviewed_by,
  reviewedAt: r.reviewed_at,
  txHash: r.tx_hash,
  attempt: r.attempt,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

async function signUrls(paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!paths.length) return out;
  const c = requireCfg();
  try {
    const res = await fetch(`${c.url}/storage/v1/object/sign/org-documents`, {
      method: "POST",
      headers: { ...headers(c), "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: 900, paths }),
    });
    if (!res.ok) return out;
    const arr = (await res.json()) as { path: string; signedURL: string | null }[];
    for (const r of arr) if (r.signedURL) out.set(r.path, `${c.url}/storage/v1${r.signedURL}`);
  } catch {
    /* documents stay listed without links */
  }
  return out;
}

// ── Chain checks ──

function registry() {
  const provider = new ethers.JsonRpcProvider(CONFIG.rpcUrl, CONFIG.chainId, { staticNetwork: true });
  return new ethers.Contract(CONFIG.registryAddress, REGISTRY_ABI, provider);
}
const chainStatus = async (w: string) => Number(await registry()["getOrgStatus"]!(w));

// Plain-data cache only (safe on Workers): who owns the registry, for 60 seconds.
let ownerCache: { value: string; at: number } | null = null;
async function registryOwner(): Promise<string> {
  if (ownerCache && Date.now() - ownerCache.at < 60_000) return ownerCache.value;
  const value = String(await registry()["owner"]!()).toLowerCase();
  ownerCache = { value, at: Date.now() };
  return value;
}

/** Validates a session token and returns the wallet. Admin calls also check on-chain ownership. */
async function session(token: string, admin = false): Promise<string> {
  const claims = await readToken(token, secret());
  if (!claims || claims.exp < Date.now()) throw new Error("SESSION_EXPIRED: Please sign in again.");
  if (admin && (await registryOwner()) !== claims.w) throw new Error("Only the registry owner can do this.");
  return claims.w;
}

/** The RPC can lag a moment behind a freshly mined block, so retry before giving up. */
async function waitForApproval(wallet: string, code: string): Promise<void> {
  const reg = registry();
  for (let i = 0; i < 6; i++) {
    const [status, onCode] = await Promise.all([reg["getOrgStatus"]!(wallet), reg["getOrgCode"]!(wallet)]);
    if (Number(status) === 2) {
      if (String(onCode).toLowerCase() !== code.toLowerCase())
        throw new Error("The on-chain organisation code does not match this application.");
      return;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error("The organisation is not approved on-chain yet. Wait a few seconds and try again.");
}

function newOrgCode(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "org";
  return ethers.keccak256(ethers.toUtf8Bytes(`CERTICHAIN-ORG:${slug}:${ethers.hexlify(ethers.randomBytes(8))}`));
}

function sniff(b: Uint8Array, mime: string): boolean {
  if (mime === "application/pdf") return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
  if (mime === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

// ── Server functions ──

/** One signature, no gas: returns a token that is valid for 8 hours. */
export const startSession = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => loginSchema.parse(d))
  .handler(async ({ data }) => {
    if (Math.abs(Date.now() - data.timestamp) > LOGIN_MAX_AGE_MS) throw new Error("Sign-in expired. Try again.");
    let signer: string;
    try {
      signer = ethers.verifyMessage(loginMessage(data.wallet, data.timestamp), data.signature);
    } catch {
      throw new Error("Invalid signature.");
    }
    if (signer.toLowerCase() !== data.wallet.toLowerCase()) throw new Error("Signature does not match the wallet.");
    const exp = Date.now() + SESSION_TTL_MS;
    return { token: await issueToken({ w: signer.toLowerCase(), exp }, secret()), exp };
  });

/** Public: lightweight status only (no personal data). */
export const getApplicationStatus = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => walletOnly.parse(d))
  .handler(async ({ data }) => {
    if (!cfg()) return { status: "unavailable" as const };
    try {
      const row = await byWallet(data.wallet.toLowerCase());
      return { status: (row?.status ?? "none") as "none" | ApplicationStatus };
    } catch {
      return { status: "unavailable" as const };
    }
  });

/** Public: name and location of an APPROVED org, shown on the verify page. */
export const getPublicProfile = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => walletOnly.parse(d))
  .handler(async ({ data }): Promise<PublicOrgProfile | null> => {
    if (!cfg()) return null;
    try {
      const rows = await select<Row[]>(
        `org_applications?wallet=eq.${data.wallet.toLowerCase()}&status=eq.approved&select=institute_name,institute_type,country,city,website,description`
      );
      const r = rows[0];
      return r
        ? { instituteName: r.institute_name, instituteType: r.institute_type, country: r.country, city: r.city, website: r.website, description: r.description }
        : null;
    } catch {
      return null;
    }
  });

/** Public: names of all APPROVED orgs (used by the admin lists). */
export const listPublicProfiles = createServerFn({ method: "GET" }).handler(async (): Promise<PublicProfileRow[]> => {
  if (!cfg()) return [];
  try {
    const rows = await select<Row[]>(
      "org_applications?status=eq.approved&select=wallet,institute_name,institute_type,city,country&limit=1000"
    );
    return rows.map((r) => ({
      wallet: r.wallet,
      instituteName: r.institute_name,
      instituteType: r.institute_type,
      city: r.city,
      country: r.country,
    }));
  } catch {
    return [];
  }
});

export const submitApplication = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => submitSchema.parse(d))
  .handler(async ({ data }) => {
    const c = requireCfg();
    const wallet = await session(data.token);
    const [status, existing] = await Promise.all([chainStatus(wallet), byWallet(wallet)]);
    if (status !== 0) throw new Error("This wallet is already registered as an organisation.");
    if (existing?.status === "pending") throw new Error("You already have an application under review.");
    if (existing?.status === "approved") throw new Error("This wallet's application was already approved.");
    if (existing && existing.attempt >= 5) throw new Error("Too many attempts. Contact the administrator.");

    const stored: ApplicationDoc[] = [];
    for (const [i, d] of data.documents.entries()) {
      const bytes = Uint8Array.from(atob(d.base64), (ch) => ch.charCodeAt(0));
      if (bytes.length > MAX_DOC_BYTES) throw new Error(`"${d.name}" is larger than 2 MB.`);
      if (!sniff(bytes, d.mime)) throw new Error(`"${d.name}" is not a valid ${d.mime} file.`);
      const safe = d.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60);
      const path = `${wallet}/${Date.now()}-${i}-${safe}`;
      const res = await fetch(`${c.url}/storage/v1/object/org-documents/${path}`, {
        method: "POST",
        headers: { ...headers(c), "Content-Type": d.mime, "x-upsert": "false" },
        body: new Blob([bytes as unknown as BlobPart], { type: d.mime }),
      });
      if (!res.ok) throw new Error("Document upload failed. Try again.");
      stored.push({ name: d.name, mime: d.mime, size: bytes.length, path });
    }

    const f = data.fields;
    const base = {
      institute_name: f.instituteName,
      institute_type: f.instituteType,
      registration_number: f.registrationNumber,
      country: f.country,
      state: f.state,
      city: f.city,
      address: f.address,
      website: f.website,
      contact_name: f.contactName,
      contact_email: f.contactEmail,
      contact_phone: f.contactPhone,
      description: f.description,
      documents: stored,
      updated_at: new Date().toISOString(),
    };
    if (existing) {
      await rest("PATCH", `org_applications?id=eq.${existing.id}`, {
        ...base,
        status: "pending",
        rejection_reason: null,
        reviewed_by: null,
        reviewed_at: null,
        tx_hash: null,
        attempt: existing.attempt + 1,
      });
      return { status: "pending" as const, orgCode: existing.org_code };
    }
    const orgCode = newOrgCode(f.instituteName);
    await rest("POST", "org_applications", { ...base, wallet, org_code: orgCode, status: "pending" });
    return { status: "pending" as const, orgCode };
  });

/** Applicant: their own full application (includes the rejection reason). */
export const getMyApplication = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => tokenOnly.parse(d))
  .handler(async ({ data }): Promise<ApplicationRecord | null> => {
    const wallet = await session(data.token);
    const row = await byWallet(wallet);
    return row ? toRecord(row) : null;
  });

/** Admin: every application, with short-lived links to the documents. */
export const listApplications = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => tokenOnly.parse(d))
  .handler(async ({ data }): Promise<ApplicationRecord[]> => {
    await session(data.token, true);
    const rows = await select<Row[]>("org_applications?select=*&order=updated_at.desc&limit=300");
    const urls = await signUrls(rows.flatMap((r) => (r.documents ?? []).map((d) => d.path)));
    return rows.map((r) => toRecord(r, urls));
  });

/** Admin: record a decision. Approvals are confirmed against the chain first. */
export const reviewApplication = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => reviewSchema.parse(d))
  .handler(async ({ data }) => {
    const admin = await session(data.token, true);
    const row = await byId(data.id);
    if (!row) throw new Error("Application not found.");
    if (row.status !== "pending") throw new Error("This application was already reviewed.");

    if (data.decision === "approved") {
      await waitForApproval(row.wallet, row.org_code);
    } else {
      if (data.reason.length < 5) throw new Error("Give a reason of at least 5 characters.");
      if ((await chainStatus(row.wallet)) !== 0) throw new Error("This wallet is already registered on-chain. Block it instead of rejecting.");
    }
    await rest("PATCH", `org_applications?id=eq.${row.id}`, {
      status: data.decision,
      rejection_reason: data.decision === "rejected" ? data.reason : null,
      reviewed_by: admin,
      reviewed_at: new Date().toISOString(),
      tx_hash: data.txHash ?? null,
      updated_at: new Date().toISOString(),
    });
    return { ok: true as const };
  });