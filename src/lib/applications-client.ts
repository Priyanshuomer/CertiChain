/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery } from "@tanstack/react-query";
import { fetchOrgCode, fetchOrgStatus, getSigner, getSignerRegistry, isDemoMode } from "./chain";
import {
  getMyApplication,
  getPublicProfile,
  listApplications,
  listPublicProfiles,
  reviewApplication,
  startSession,
  submitApplication,
  type ApplicationFields,
  type DOC_MIMES,
  type PublicProfileRow,
} from "./applications";
import { loginMessage } from "./signed-auth";

type TxLike = { hash?: string; wait?: () => Promise<unknown> };

// ── Session: sign once (no gas), then everything is silent for 8 hours ──

const KEY = "certichain-session";
interface Stored {
  wallet: string;
  token: string;
  exp: number;
}

function readStored(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

/** True when this wallet already has a valid session on this device. */
export function hasSession(wallet?: string | null): boolean {
  if (typeof window === "undefined" || !wallet) return false;
  const s = readStored();
  return !!s && s.wallet === wallet.toLowerCase() && s.exp - Date.now() > 60_000;
}

export function clearSession() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

let inflight: Promise<string> | null = null;

/** Returns a valid token, asking the wallet to sign only if there is none. */
export function ensureSession(): Promise<string> {
  if (isDemoMode()) return Promise.reject(new Error("Applications need a live deployment. Demo mode has no backend."));
  inflight ??= (async () => {
    const signer = await getSigner();
    const wallet = (await signer.getAddress()).toLowerCase();
    const s = readStored();
    if (s && s.wallet === wallet && s.exp - Date.now() > 60_000) return s.token;
    const timestamp = Date.now();
    const signature = await signer.signMessage(loginMessage(wallet, timestamp));
    const { token, exp } = await startSession({ data: { wallet, timestamp, signature } });
    try {
      localStorage.setItem(KEY, JSON.stringify({ wallet, token, exp }));
    } catch {
      /* storage blocked: the token still works for this call */
    }
    return token;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** Runs a server call with the session token and re-signs once if the server says it expired. */
async function call<T>(fn: (token: string) => Promise<T>): Promise<T> {
  let token = await ensureSession();
  try {
    return await fn(token);
  } catch (e) {
    if (e instanceof Error && e.message.includes("SESSION_EXPIRED")) {
      clearSession();
      token = await ensureSession();
      return fn(token);
    }
    throw e;
  }
}

// ── Applicant ──

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("Couldn't read the file."));
    r.readAsDataURL(file);
  });
}

export async function applyForOrg(fields: ApplicationFields, files: File[]) {
  const documents = await Promise.all(
    files.map(async (f) => ({
      name: f.name.slice(0, 100),
      mime: f.type as (typeof DOC_MIMES)[number],
      size: f.size,
      base64: await fileToBase64(f),
    }))
  );
  return call((token) => submitApplication({ data: { token, fields, documents } }));
}

export const loadMyApplication = () => call((token) => getMyApplication({ data: { token } }));

// ── Admin ──

export const loadAllApplications = () => call((token) => listApplications({ data: { token } }));

export const recordDecision = (id: string, decision: "approved" | "rejected", reason: string, txHash?: string) =>
  call((token) => reviewApplication({ data: { token, id, decision, reason, ...(txHash ? { txHash } : {}) } }));

/** Sign in (silent if already done), run the optional on-chain work, then record the decision. */
export async function decideApplication(
  id: string,
  decision: "approved" | "rejected",
  reason: string,
  work?: () => Promise<string | undefined>
) {
  await ensureSession();
  const txHash = work ? await work() : undefined;
  return recordDecision(id, decision, reason, txHash);
}

/**
 * Registers and approves on-chain. Both transactions are sent back to back and
 * confirmed together, which is about twice as fast as waiting for each one.
 * Safe to run again if an earlier attempt stopped half-way.
 */
export async function registerAndApproveOnChain(
  wallet: string,
  orgCode: string,
  onStep?: (message: string) => void
): Promise<string | undefined> {
  const status = await fetchOrgStatus(wallet);
  if (status === 2) return undefined;
  if (status === 3) throw new Error("This organisation is blocked on-chain. Re-approve it from Manage organisations.");
  if (status === 1 && (await fetchOrgCode(wallet)).toLowerCase() !== orgCode.toLowerCase())
    throw new Error("This wallet is already registered on-chain with a different code.");

  const reg = (await getSignerRegistry()) as any;
  const total = status === 0 ? 2 : 1;
  const sent: TxLike[] = [];
  if (status === 0) {
    onStep?.(`Confirm 1 of ${total} in your wallet…`);
    sent.push((await reg.registerOrg(wallet, orgCode)) as TxLike);
  }
  onStep?.(`Confirm ${total} of ${total} in your wallet…`);
  // Explicit gas limit: estimating approveOrg would fail while registerOrg is still pending.
  sent.push((await reg.approveOrg(wallet, { gasLimit: 150_000n })) as TxLike);
  onStep?.("Waiting for the network…");
  await Promise.all(sent.map((t) => t.wait?.()));
  return sent[sent.length - 1]?.hash;
}

// ── Public data ──

/** Verified institute details for an issuing wallet (null if none or backend off). */
export function usePublicOrgProfile(wallet: string) {
  return useQuery({
    queryKey: ["org-profile", wallet.toLowerCase()],
    enabled: !!wallet && !isDemoMode(),
    staleTime: 300_000,
    retry: 0,
    queryFn: () => getPublicProfile({ data: { wallet } }),
  });
}

/** wallet (lowercase) to verified institute details, for the admin lists. */
export function useOrgProfiles() {
  return useQuery({
    queryKey: ["org-profiles"],
    enabled: !isDemoMode(),
    staleTime: 60_000,
    retry: 0,
    queryFn: async () => {
      const rows = await listPublicProfiles();
      return new Map<string, PublicProfileRow>(rows.map((r) => [r.wallet.toLowerCase(), r]));
    },
  });
}